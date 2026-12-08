// Inhalt & Daten: Gerichte, Joker, Rad-Aufbau, Vorschaubild, Icons, Firebase-Regeln
const fs = require("fs");
const path = require("path");
const { test, expect, D, DB_URL, HTML, ROOT } = require("./helpers");

test.describe("Inhalt und Daten", () => {
  test("Gerichte und Joker sind vollständig und eindeutig", async ({ page, openAt }) => {
    await openAt(page, D(2026, 12, 7, 10));
    const info = await page.evaluate(() => window.__omaRad.ITEMS.map((x) => ({ name: x.name, e: x.e, q: x.q, joker: x.joker || null, short: x.short || null, fleisch: x.fleisch === true })));
    const dishes = info.filter((x) => !x.joker);
    const jokers = info.filter((x) => x.joker);

    expect(dishes.length).toBe(21);
    expect(jokers.map((j) => j.name)).toEqual(["Oma entscheidet", "Opa wünscht sich was"]);
    expect(new Set(info.map((x) => x.name)).size, "doppelte Namen").toBe(info.length);
    for (const x of info) {
      expect(x.name.trim(), "leerer Name").not.toBe("");
      expect(x.name.length, `"${x.name}" ist länger als die Datenbank erlaubt`).toBeLessThanOrEqual(60);
      expect(x.e, `"${x.name}" hat kein Emoji`).toBeTruthy();
      expect(x.q && x.q.length > 5, `"${x.name}" hat keinen Spruch`).toBeTruthy();
    }
    // Die Korrekturen aus dem Chat sind drin
    for (const n of ["Knödel mit Pilzen", "Nudeln mit Tomatensoße", "Kartoffelgulasch", "Fleischpflanzerl", "Reiberdatschi",
      "Nudelauflauf", "Kartoffelsuppe", "Leberknödelsuppe", "Paprika-Sahne-Schnitzel"]) {
      expect(dishes.map((d) => d.name)).toContain(n);
    }
    for (const n of ["Spinat mit Butter", "Spinatknödel mit Butter", "Kartoffeln", "Reisauflauf", "Bauerntopf", "Suppe",
      "Leberknödel", "Fleisch-Sahne-Ofen", "Doppelt Nachtisch", "Wunschessen"]) {
      expect(info.map((d) => d.name), `"${n}" wurde entfernt`).not.toContain(n);
    }
    expect(new Set(dishes.map((x) => x.e)).size, "jedes Gericht hat ein eigenes Emoji").toBe(dishes.length);
    // Fleischpause: genau diese Gerichte zählen als Fleisch (Joker nie)
    expect(info.filter((x) => x.fleisch).map((x) => x.name)).toEqual(["Schnitzel", "Gulasch", "Kartoffelgulasch",
      "Fleischpflanzerl", "Bolognese", "Lasagne", "Leberknödelsuppe", "Paprika-Sahne-Schnitzel"]);
  });

  test("Speisekarte zeigt alle Gerichte und Joker", async ({ page, openAt }) => {
    await openAt(page, D(2026, 12, 7, 10));
    await expect(page.locator("#menuCount")).toHaveText("21 Gerichte");
    await expect(page.locator("#menuList li")).toHaveCount(21);
    await expect(page.locator("#menuList")).toContainText("🍜 Nudelauflauf");
    await expect(page.locator("#menuJokers")).toContainText("2 goldene Joker-Felder");
    await expect(page.locator("#menuJokers")).not.toContainText("Nachtisch");
    await expect(page.locator("#menuJokers")).not.toContainText("Wunschessen");
    for (const j of ["Oma entscheidet", "Opa wünscht sich was"]) {
      await expect(page.locator("#menuJokers")).toContainText(j);
    }
  });

  test("Rad: Joker nie nebeneinander, Nachbarfelder nie gleichfarbig", async ({ page, openAt }) => {
    await openAt(page, D(2026, 12, 7, 10));
    const fills = await page.evaluate(() => [...document.querySelectorAll("#disk > path")].map((p) => p.getAttribute("fill")));
    const jokers = await page.evaluate(() => window.__omaRad.ITEMS.map((x) => !!x.joker));
    expect(fills.length).toBe(23);
    for (let i = 0; i < fills.length; i++) {
      const j = (i + 1) % fills.length;
      expect(fills[i], `Feld ${i} und ${j} haben dieselbe Farbe`).not.toBe(fills[j]);
      expect(jokers[i] && jokers[j], `Joker ${i} und ${j} liegen nebeneinander`).toBeFalsy();
    }
  });

  test("Rad: jede Beschriftung passt zwischen Mitte und Emoji", async ({ page, openAt }) => {
    await openAt(page, D(2026, 12, 7, 10));
    await page.evaluate(() => document.fonts && document.fonts.ready);
    // Beschriftung endet bei 150 (vor dem Emoji); die goldene Mitte reicht bis ca. 63 – Platz ab 72
    // (1–2 Einheiten Spielraum für Buchstaben, die etwas über ihre Box hinausragen)
    const labels = await page.evaluate(() => [...document.querySelectorAll("#disk text[text-anchor='end']")].map((t) => {
      const b = t.getBBox();
      return { text: t.textContent, start: b.x, end: b.x + b.width, size: parseFloat(t.getAttribute("font-size")) };
    }));
    expect(labels.length).toBe(23);
    for (const l of labels) {
      expect(l.size, `"${l.text}" zu klein`).toBeGreaterThanOrEqual(9.5);
      expect(l.start, `"${l.text}" ragt in die Mitte`).toBeGreaterThanOrEqual(70);
      expect(l.end, `"${l.text}" ragt ins Emoji (beginnt bei ca. 157)`).toBeLessThanOrEqual(154);
    }
  });

  test("Vorschau für WhatsApp, Icons und Handy-Einstellungen", async ({ page, request, openAt }) => {
    await openAt(page, D(2026, 12, 7, 10));
    await expect(page).toHaveTitle(/Oma Heidis Weihnachts-Kochstube/);
    const meta = (sel) => page.locator(sel).getAttribute("content");
    expect(await meta('meta[name="viewport"]')).toContain("viewport-fit=cover");
    const ogImage = await meta('meta[property="og:image"]');
    const ogUrl = await meta('meta[property="og:url"]');
    expect(ogImage).toMatch(/^https:\/\/felixmk99\.github\.io\/oma-heidis-kochstube\/og-image\.jpg$/);
    expect(ogUrl).toBe("https://felixmk99.github.io/oma-heidis-kochstube/");

    const og = fs.readFileSync(path.join(ROOT, "og-image.jpg"));
    expect(og.length, "WhatsApp zeigt Vorschaubilder nur bis ca. 300 KB").toBeLessThan(300 * 1024);
    expect(og[0] === 0xff && og[1] === 0xd8, "og-image.jpg ist kein JPEG").toBeTruthy();

    const icon = fs.readFileSync(path.join(ROOT, "apple-touch-icon.png"));
    expect(icon.readUInt32BE(16), "Icon-Breite").toBe(180);
    expect(icon.readUInt32BE(20), "Icon-Höhe").toBe(180);

    for (const f of ["favicon.svg", "apple-touch-icon.png", "og-image.jpg"]) {
      const res = await request.get("/" + f);
      expect(res.ok(), `${f} fehlt`).toBeTruthy();
    }
    expect(fs.readFileSync(path.join(ROOT, "favicon.svg"), "utf8")).toContain("<svg");
  });

  test("Firebase: Adresse und Regeln passen zum Code", async () => {
    expect(DB_URL).toMatch(/^https:\/\/[a-z0-9-]+\.europe-west1\.firebasedatabase\.app$/);
    const rules = JSON.parse(fs.readFileSync(path.join(ROOT, "firebase-regeln.json"), "utf8")).rules;
    expect(rules[".read"]).toBe(false);
    expect(rules[".write"]).toBe(false);
    const day = rules["oma-heidi"].days.$day;
    expect(rules["oma-heidi"].days[".read"]).toBe(true);
    expect(day[".write"]).toBe("newData.exists()");
    // „d“ stammt vom entfernten Joker „Doppelt Nachtisch“ und bleibt in den Regeln erlaubt,
    // damit die Regeln in Firebase nicht neu eingefügt werden müssen
    expect(Object.keys(day).sort()).toEqual(["$other", ".validate", ".write", "d", "n", "s", "t", "x"].sort());
    // Der Code schickt genau diese Felder (und kein „d“ mehr)
    const cleanRec = HTML.slice(HTML.indexOf("function cleanRec"), HTML.indexOf("function loadDays"));
    for (const f of ["n:", "t:", "s:", "x:"]) expect(cleanRec).toContain(f);
    expect(cleanRec).not.toMatch(/\bd:/);
    expect(HTML).toContain('const DB_PATH = "oma-heidi/days";');
  });

  test("Seite teilen: WhatsApp-Link enthält die Adresse", async ({ page, openAt }) => {
    await openAt(page, D(2026, 12, 7, 10));
    const href = await page.locator("#sharePage").getAttribute("href");
    expect(href.startsWith("https://wa.me/?text=")).toBeTruthy();
    expect(decodeURIComponent(href)).toContain("127.0.0.1:4173/");
  });

  test("Adventskalender: jeder Tag vom 1. Dezember bis 6. Januar hat einen eigenen Spruch", async ({ page, openAt }) => {
    await openAt(page, D(2026, 12, 7, 10));
    const r = await page.evaluate(() => {
      const of = (y, m, d) => window.__omaRad.dailyOf(new Date(y, m - 1, d, 10));
      const days = [];
      for (let d = 1; d <= 31; d++) days.push(of(2026, 12, d));
      for (let d = 1; d <= 6; d++) days.push(of(2027, 1, d));
      return {
        days,
        // andere Jahre: gleicher Spruch am gleichen Datum
        sameIn2030: JSON.stringify(of(2030, 12, 7)) === JSON.stringify(of(2026, 12, 7)),
        outside: [of(2026, 11, 30), of(2027, 1, 7), of(2027, 6, 15)],
      };
    });
    expect(r.days).toHaveLength(37);
    for (const [i, day] of r.days.entries()) {
      expect(day, `Tag ${i + 1}`).not.toBeNull();
      expect(day.text.trim().length, `Tag ${i + 1} hat Text`).toBeGreaterThan(10);
      expect(day.text.length, `Tag ${i + 1} nicht zu lang: ${day.text}`).toBeLessThanOrEqual(90);
    }
    const texts = r.days.map((x) => x.text);
    expect(new Set(texts).size, "kein Spruch doppelt").toBe(texts.length);
    expect(r.days.slice(0, 24).map((x) => x.tag)).toEqual(Array.from({ length: 24 }, (_, i) => `Türchen ${i + 1}`));
    expect(r.days.slice(24).map((x) => x.tag)).toEqual([
      "1. Weihnachtstag", "2. Weihnachtstag", "Zwischen den Jahren", "Zwischen den Jahren", "Zwischen den Jahren",
      "Zwischen den Jahren", "Silvester", "Neujahr", "Neues Jahr", "Neues Jahr", "Neues Jahr", "Neues Jahr", "Dreikönigstag",
    ]);
    expect(r.sameIn2030).toBe(true);
    expect(r.outside).toEqual([null, null, null]);
  });
});
