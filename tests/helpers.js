// Gemeinsame Werkzeuge für alle Tests.
const { test: base, expect } = require("@playwright/test");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const HTML = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const DB_URL = (HTML.match(/const SHARED_DB_URL = "([^"]*)"/) || [])[1];
const DB_HOST = DB_URL ? new URL(DB_URL).host : null;

// ---------------------------------------------------------------------------
// Nachgebaute Firebase-Datenbank. Prüft jede Schreib-Anfrage nach denselben
// Regeln wie firebase-regeln.json – ein Verstoß lässt den Test scheitern.
// ---------------------------------------------------------------------------
class FakeFirebase {
  constructor() {
    this.days = {};
    this.mode = "ok"; // ok | down | denied
    this.requests = [];
    this.violations = [];
    this.gate = null;   // Promise: hält Schreib-Anfragen fest, bis sie erfüllt ist (langsames Netz)
    this.waiting = 0;
  }

  static validate(key, body) {
    const errs = [];
    if (!/^20[0-9][0-9]-[01][0-9]-[0-3][0-9]$/.test(key)) errs.push(`ungültiger Tag "${key}"`);
    if (body === null || body === undefined) { errs.push("Löschen ist verboten"); return errs; }
    if (typeof body !== "object" || Array.isArray(body)) { errs.push("kein Objekt"); return errs; }
    for (const k of Object.keys(body)) if (!["n", "t", "s", "d", "x"].includes(k)) errs.push(`unerlaubtes Feld "${k}"`);
    if (typeof body.n !== "string") errs.push("n fehlt oder ist kein Text");
    else if (body.n.length > 60) errs.push("n zu lang");
    if (typeof body.t !== "number") errs.push("t fehlt oder ist keine Zahl");
    if ("s" in body && (typeof body.s !== "number" || body.s < 0 || body.s > 99)) errs.push("s ungültig");
    if ("d" in body && typeof body.d !== "number") errs.push("d ungültig");
    if ("x" in body) {
      const xs = Array.isArray(body.x) ? body.x : (body.x && typeof body.x === "object" ? Object.values(body.x) : null);
      if (!xs) errs.push("x ungültig");
      else for (const v of xs) if (typeof v !== "string" || v.length > 60) errs.push("x enthält Ungültiges");
    }
    return errs;
  }

  async handle(route) {
    const req = route.request();
    const url = new URL(req.url());
    const cors = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET,PUT,OPTIONS", "access-control-allow-headers": "*" };
    const json = (status, data) => route.fulfill({ status, headers: cors, contentType: "application/json", body: JSON.stringify(data) });
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    this.requests.push(`${req.method()} ${url.pathname}${url.search}`);
    if (this.mode === "down") return route.fulfill({ status: 503, headers: cors, body: "Service Unavailable" });
    if (this.mode === "denied") return json(401, { error: "Permission denied" });

    const m = url.pathname.match(/^\/oma-heidi\/days(?:\/([^/]+))?\.json$/);
    if (!m) return json(401, { error: "Permission denied" }); // alles andere ist laut Regeln gesperrt
    const key = m[1];

    if (req.method() === "GET") {
      if (key) return json(200, this.days[key] ?? null);
      let keys = Object.keys(this.days).sort();
      const orderBy = url.searchParams.get("orderBy");
      const limit = url.searchParams.get("limitToLast");
      if (orderBy !== null && orderBy !== '"$key"') return json(400, { error: "orderBy must be a valid JSON encoded path" });
      if (limit !== null) keys = keys.slice(-Number(limit));
      if (!keys.length) return json(200, null);
      const out = {};
      for (const k of keys) out[k] = this.days[k];
      return json(200, out);
    }
    if (req.method() === "PUT" && key) {
      if (this.gate) { this.waiting++; await this.gate; this.waiting--; }
      let body;
      try { body = JSON.parse(req.postData() || "null"); } catch (e) { return json(400, { error: "Invalid data; couldn't parse JSON object" }); }
      const errs = FakeFirebase.validate(key, body);
      if (errs.length) {
        this.violations.push(`${key}: ${errs.join(", ")} – ${JSON.stringify(body)}`);
        return json(401, { error: "Permission denied" });
      }
      if (Array.isArray(body.x) && body.x.length === 0) delete body.x; // Firebase speichert leere Listen nicht
      this.days[key] = body;
      return json(200, body);
    }
    return json(405, { error: "Method not allowed" });
  }

  async attach(target) {
    if (DB_HOST) await target.route(`https://${DB_HOST}/**`, (r) => this.handle(r));
  }
}

// ---------------------------------------------------------------------------
// Steuerbarer Zufall: Ersetzt Math.random und crypto.getRandomValues.
//   __seed(zahl)      → reproduzierbare Zufallsfolge
//   __queue([werte])  → genau diese Werte zuerst, danach weiter wie vorher
// ---------------------------------------------------------------------------
const RANDOM_SCRIPT = () => {
  const realRandom = Math.random.bind(Math);
  const realGRV = crypto.getRandomValues.bind(crypto);
  let source = null;
  const queue = [];
  const next = () => (queue.length ? queue.shift() : source ? source() : realRandom());
  Math.random = () => next();
  crypto.getRandomValues = (arr) => {
    if (arr instanceof Uint32Array && (queue.length || source)) {
      for (let i = 0; i < arr.length; i++) arr[i] = Math.min(4294967295, Math.floor(next() * 4294967296));
      return arr;
    }
    return realGRV(arr);
  };
  window.__seed = (seed) => {
    let a = seed >>> 0;
    source = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  window.__queue = (values) => { queue.push(...values); };
  window.__clearQueue = () => { queue.length = 0; };
};

// ---------------------------------------------------------------------------
// Test-Grundausstattung: Fehler sammeln, Firebase nachbauen, Schriften stubben
// ---------------------------------------------------------------------------
async function prepareContext(context, db) {
  await db.attach(context);
  // Schriften: bei GitHub (CI) bzw. mit ECHTE_SCHRIFT=1 echt laden, damit die Beschriftung mit der
  // echten Schrift geprüft wird – sonst leer (schneller, klappt auch ohne Internet)
  if (!process.env.CI && !process.env.ECHTE_SCHRIFT) {
    await context.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, contentType: "text/css", body: "" }));
  }
  await context.addInitScript(RANDOM_SCRIPT);
}

function opener(errors) {
  // Öffnet die Seite zu einem bestimmten Zeitpunkt (Uhr ist danach steuerbar)
  return async (page, time, { reload = false } = {}) => {
    if (!page.__omaSetup) {
      page.__omaSetup = true;
      const tag = page.__omaName ? `[${page.__omaName}] ` : "";
      page.on("pageerror", (e) => errors.push(`${tag}Seitenfehler: ${e.message}`));
      page.on("console", (m) => {
        if (m.type() !== "error") return;
        // Absichtlich ausgeschaltete Datenbank (Funkloch/keine Rechte) meldet der Browser selbst – das ist kein Seitenfehler
        if (/Failed to load resource: the server responded with a status of (401|503)/.test(m.text())) return;
        errors.push(`${tag}Konsole: ${m.text()}`);
      });
      await page.clock.install({ time });
      // Uhr sofort anhalten: Ab jetzt läuft die Zeit nur, wenn der Test es sagt (runFor).
      // Sonst könnten z. B. Schneeflocken zwischendurch die vorbereiteten Zufallszahlen verbrauchen.
      await page.clock.pauseAt(new Date(time).getTime() + 1000);
    } else {
      await page.clock.setSystemTime(time);
    }
    if (reload) await page.reload(); else await page.goto("/");
    await expect.poll(() => page.evaluate(() => !!window.__omaRad && document.querySelectorAll("#disk path").length > 0),
      { message: "Seite lädt" }).toBe(true);
    await page.clock.runFor(200);
    return page;
  };
}

const test = base.extend({
  db: async ({}, use) => {
    await use(new FakeFirebase());
  },
  errors: async ({}, use) => {
    await use([]);
  },
  openAt: async ({ context, db, errors }, use) => {
    await prepareContext(context, db);
    await use(opener(errors));
    expect(db.violations, "Schreibversuche, die gegen die Firebase-Regeln verstoßen").toEqual([]);
    expect(errors, "JavaScript-Fehler auf der Seite").toEqual([]);
  },
  // Ein weiteres Handy (eigener Speicher, gleiche Datenbank) – z. B. Omas Handy
  newDevice: async ({ browser, db, errors, openAt }, use, testInfo) => {
    const contexts = [];
    await use(async (name = "Oma") => {
      const { viewport, isMobile, hasTouch, userAgent, deviceScaleFactor, baseURL, reducedMotion } = testInfo.project.use;
      const context = await browser.newContext({ viewport, isMobile, hasTouch, userAgent, deviceScaleFactor, baseURL, reducedMotion });
      contexts.push(context);
      await prepareContext(context, db);
      const page = await context.newPage();
      page.__omaName = name;
      return page;
    });
    for (const c of contexts) await c.close();
  },
});

// ---------------------------------------------------------------------------
// Hilfsfunktionen für die Seite
// ---------------------------------------------------------------------------
const D = (y, m, d, h = 12, min = 0, s = 0) => new Date(y, m - 1, d, h, min, s);

async function waitForResult(page, maxMs = 20000) {
  for (let t = 0; t < maxMs; t += 250) {
    await page.clock.runFor(250);
    if (await page.evaluate(() => document.getElementById("overlay").classList.contains("show"))) break;
  }
  await page.clock.runFor(400);
  return readResult(page);
}

async function readResult(page) {
  return page.evaluate(() => {
    const $ = (id) => document.getElementById(id);
    return {
      shown: $("overlay").classList.contains("show"),
      name: $("dishName").textContent.replace(/!$/, ""),
      emoji: $("dishEmoji").textContent,
      verdict: $("verdict").textContent,
      quip: $("quip").textContent,
      forDay: $("forDay").textContent,
      meatNote: $("meatNote").hidden ? null : $("meatNote").textContent,   // „Fleischpause“-Hinweis
      wa: decodeURIComponent(($("waBtn").getAttribute("href") || "").replace("https://wa.me/?text=", "")),
      waHidden: $("waBtn").hidden,
      againHidden: $("againBtn").hidden,
      okHidden: $("okBtn").hidden,        // „Eintragen“ (nur Wochenplanung)
      okText: $("okBtn").textContent,
      fixHidden: $("fixBtn").hidden,      // „Gericht gleich eintragen“ (nur Joker)
    };
  });
}

// Dreht und wartet aufs Ergebnis. `via` = Knopf-ID (spinBtn, hub, againBtn)
async function spin(page, { via = "spinBtn", queue } = {}) {
  if (queue) await page.evaluate((q) => window.__queue(q), queue);
  await page.evaluate((id) => document.getElementById(id).click(), via);
  return waitForResult(page);
}

// Findet eine Zufallszahl, bei der pickIndex genau dieses Feld wählt.
// `day` = Essenstag, für den gedreht wird (ohne: der Tag, für den der große Knopf gerade dreht)
async function randomFor(page, name, day) {
  return page.evaluate(([name, day]) => {
    const { ITEMS, pickIndex } = window.__omaRad;
    const want = ITEMS.findIndex((x) => x.name === name);
    for (let i = 0; i < 4000; i++) {
      const r = (i + 0.5) / 4000;
      window.__clearQueue();
      window.__queue([r]);
      if (pickIndex(undefined, day || undefined) === want) { window.__clearQueue(); return r; }
    }
    window.__clearQueue();
    return null;
  }, [name, day || null]);
}

// Dreht so, dass garantiert `name` herauskommt (opts.day bei „Nochmal drehen“ in der Wochenplanung)
async function spinTo(page, name, opts = {}) {
  const r = await randomFor(page, name, opts.day);
  expect(r, `"${name}" ist gerade nicht auslosbar`).not.toBeNull();
  return spin(page, { ...opts, queue: [r, ...(opts.after || [])] });
}

// Welches Feld zeigt der Löffel gerade an? (aus der echten Drehung des Rads berechnet)
async function pointerItem(page) {
  return page.evaluate(() => {
    const m = getComputedStyle(document.getElementById("disk")).transform.match(/matrix\(([^,]+),\s*([^,]+)/);
    const ang = m ? (Math.atan2(+m[2], +m[1]) * 180) / Math.PI : 0;
    const n = window.__omaRad.ITEMS.length;
    const idx = Math.floor(((((-ang) % 360) + 360) % 360) / (360 / n));
    return { idx, name: window.__omaRad.ITEMS[idx].name, angle: ang };
  });
}

const days = (page) => page.evaluate(() => window.__omaRad.loadDays());
const setDays = (page, data) => page.evaluate((d) => window.__omaRad.saveDays(d), data);
const planText = (page) => page.evaluate(() =>
  document.getElementById("plan").hidden ? null : `${document.getElementById("planDay").textContent} ${document.getElementById("planDish").textContent}`);
const chips = (page) => page.evaluate(() => [...document.querySelectorAll("#chips .chip")].map((c) => ({ text: c.firstChild.textContent, date: c.querySelector("small").textContent, day: c.dataset.day })));
const syncText = (page) => page.evaluate(() => document.getElementById("syncState").textContent);
const closeCard = (page) => page.evaluate(() => document.getElementById("closeBtn").click());

module.exports = {
  test, expect, FakeFirebase, RANDOM_SCRIPT, D, DB_URL, DB_HOST, HTML, ROOT,
  spin, spinTo, randomFor, waitForResult, readResult, pointerItem,
  days, setDays, planText, chips, syncText, closeCard,
};
