// Gemeinsamer Verlauf über Firebase: zwei Handys, Funkloch, Rechte, kaputte Daten
const { test, expect, D, DB_HOST, spinTo, days, setDays, planText, chips, syncText, closeCard } = require("./helpers");

const MON = (h, min = 0, s = 0) => D(2026, 12, 7, h, min, s);
const OK = "🔗 Gemeinsamer Verlauf mit Oma";
const OFFLINE = "📴 Gerade keine Verbindung – wird später abgeglichen";
const DENIED = "⚠️ Datenbank verweigert den Zugriff – Regeln in Firebase prüfen";

test.describe("Gemeinsamer Verlauf", () => {
  test("Ergebnis landet regelkonform in der Datenbank", async ({ page, openAt, db }) => {
    await openAt(page, MON(9));
    await expect.poll(() => syncText(page)).toBe(OK);
    await spinTo(page, "Gulasch");
    await expect.poll(() => db.days["2026-12-07"]).toBeTruthy();
    const r = db.days["2026-12-07"];
    expect(Object.keys(r).sort()).toEqual(["n", "s", "t", "x"]);
    expect(r).toMatchObject({ n: "Gulasch", s: 1, x: ["Gulasch"] });
    expect(r.t).toBeGreaterThanOrEqual(MON(9).getTime());
    await expect.poll(async () => (await days(page))["2026-12-07"].p).toBeUndefined();
    expect(db.requests.filter((q) => !/^(GET|PUT) /.test(q)), "nur lesen und schreiben, nie löschen").toEqual([]);
  });

  test("Oma öffnet die Seite und sieht, was du gedreht hast", async ({ page, openAt, newDevice, db }) => {
    await openAt(page, MON(9));
    await spinTo(page, "Gulasch");
    await expect.poll(() => db.days["2026-12-07"]).toBeTruthy();
    const oma = await newDevice("Oma");
    await openAt(oma, MON(9, 5));
    await expect.poll(() => planText(oma)).toBe("📅 Heute gibt's: 🍲 Gulasch");
    await expect.poll(() => syncText(oma)).toBe(OK);
  });

  test("Oma dreht danach nochmal → dein Handy übernimmt es (spätestens nach 1 Minute)", async ({ page, openAt, newDevice, db }) => {
    await openAt(page, MON(9));
    await spinTo(page, "Gulasch");
    await expect.poll(() => db.days["2026-12-07"]).toBeTruthy();
    await closeCard(page);

    const oma = await newDevice("Oma");
    await openAt(oma, MON(9, 3));
    await expect.poll(() => planText(oma)).toBe("📅 Heute gibt's: 🍲 Gulasch");
    const res = await spinTo(oma, "Lasagne");
    expect(res.verdict, "Oma sieht: zweiter Versuch").toBe("Na gut, zweiter Versuch …");
    await expect.poll(() => db.days["2026-12-07"].n).toBe("Lasagne");

    await page.clock.fastForward(61_000);
    await expect.poll(() => planText(page)).toBe("📅 Heute gibt's: 🥧 Lasagne");
    const mine = (await days(page))["2026-12-07"];
    expect(mine).toMatchObject({ n: "Lasagne", s: 2 });
    expect(mine.x.sort()).toEqual(["Gulasch", "Lasagne"]);
  });

  test("Zurück zur Seite (aus WhatsApp) → sofort abgeglichen", async ({ page, openAt, newDevice, db }) => {
    await openAt(page, MON(9));
    const oma = await newDevice("Oma");
    await openAt(oma, MON(9, 1));
    await spinTo(oma, "Kartoffelsuppe");
    await expect.poll(() => db.days["2026-12-07"]).toBeTruthy();
    expect(await planText(page)).toBeNull();
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect.poll(() => planText(page)).toBe("📅 Heute gibt's: 🥔 Kartoffelsuppe");
  });

  test("Funkloch: Ergebnis wird gemerkt und später automatisch hochgeladen", async ({ page, openAt, db }) => {
    db.mode = "down";
    await openAt(page, MON(9));
    await expect.poll(() => syncText(page)).toBe(OFFLINE);
    await spinTo(page, "Gulasch");
    expect(await planText(page)).toBe("📅 Heute gibt's: 🍲 Gulasch");
    expect((await days(page))["2026-12-07"].p, "wartet aufs Hochladen").toBe(1);
    expect(db.days).toEqual({});
    db.mode = "ok";
    await page.clock.fastForward(61_000);
    await expect.poll(() => db.days["2026-12-07"] && db.days["2026-12-07"].n).toBe("Gulasch");
    await expect.poll(() => syncText(page)).toBe(OK);
    await expect.poll(async () => (await days(page))["2026-12-07"].p).toBeUndefined();
  });

  test("Beide drehen im Funkloch → danach gilt das spätere Ergebnis auf beiden Handys", async ({ page, openAt, newDevice, db }) => {
    db.mode = "down";
    await openAt(page, MON(9));
    await spinTo(page, "Gulasch");
    const oma = await newDevice("Oma");
    await openAt(oma, MON(9, 2));
    await spinTo(oma, "Lasagne");
    db.mode = "ok";
    await page.clock.fastForward(61_000);
    await expect.poll(() => db.days["2026-12-07"] && db.days["2026-12-07"].n).toBe("Gulasch");
    await oma.clock.fastForward(61_000);
    await expect.poll(() => db.days["2026-12-07"].n).toBe("Lasagne");
    await page.clock.fastForward(61_000);
    await expect.poll(() => planText(page)).toBe("📅 Heute gibt's: 🥧 Lasagne");
    await expect.poll(() => planText(oma)).toBe("📅 Heute gibt's: 🥧 Lasagne");
    expect([...db.days["2026-12-07"].x].sort(), "beide Ergebnisse bleiben für die Sperre erhalten").toEqual(["Gulasch", "Lasagne"]);
  });

  test("Omas Handy-Uhr geht 5 Minuten vor – dein späteres Drehen gewinnt trotzdem", async ({ page, openAt, newDevice, db }) => {
    const oma = await newDevice("Oma");
    await openAt(oma, MON(9, 5)); // eigentlich 9:00
    await spinTo(oma, "Lasagne");
    await expect.poll(() => db.days["2026-12-07"]).toBeTruthy();
    await openAt(page, MON(9, 2)); // eigentlich 9:02 – also später
    await expect.poll(() => planText(page)).toBe("📅 Heute gibt's: 🥧 Lasagne");
    await spinTo(page, "Gulasch");
    await expect.poll(() => db.days["2026-12-07"].n).toBe("Gulasch");
    await oma.clock.fastForward(61_000);
    await expect.poll(() => planText(oma)).toBe("📅 Heute gibt's: 🍲 Gulasch");
  });

  test("Korrektur von Hand erreicht auch Omas Handy", async ({ page, openAt, newDevice, db }) => {
    await openAt(page, D(2026, 12, 7, 16));
    await setDays(page, { "2026-12-07": { n: "Gulasch", t: 1, s: 1, x: ["Gulasch"], p: 1 } });
    await openAt(page, D(2026, 12, 7, 16), { reload: true });
    await expect.poll(() => db.days["2026-12-07"]).toBeTruthy();
    await page.locator('#chips .chip[data-day="2026-12-07"]').click();
    await page.locator("#pickerGrid .pick", { hasText: "Käsespätzle" }).click();
    await expect.poll(() => db.days["2026-12-07"].n).toBe("Käsespätzle");
    const oma = await newDevice("Oma");
    await openAt(oma, D(2026, 12, 7, 17));
    await expect.poll(async () => (await chips(oma)).map((c) => c.text)).toEqual(["🫕 Käsespätzle"]);
  });

  test("Änderung während eines langsamen Uploads wird gleich hinterhergeschickt", async ({ page, openAt, db }) => {
    await openAt(page, MON(9));
    await spinTo(page, "Gulasch");
    await expect.poll(() => db.days["2026-12-07"]).toBeTruthy();
    await closeCard(page);
    const pick = (name) => page.evaluate((name) => {
      document.getElementById("planEdit").click();
      [...document.querySelectorAll("#pickerGrid .pick")].find((b) => b.textContent.includes(name)).click();
    }, name);
    let release;
    db.gate = new Promise((r) => (release = r));
    await pick("Milchreis");
    await expect.poll(() => db.waiting, "Upload von Milchreis hängt im langsamen Netz").toBe(1);
    await pick("Pfannkuchen");
    db.gate = null;
    release();
    // ohne auf den Minuten-Abgleich zu warten:
    await expect.poll(() => db.days["2026-12-07"].n, { timeout: 5000 }).toBe("Pfannkuchen");
    await expect.poll(async () => (await days(page))["2026-12-07"].p).toBeUndefined();
  });

  test("Datenbank verweigert den Zugriff → klare Meldung, Rad geht trotzdem", async ({ page, openAt, db }) => {
    db.mode = "denied";
    await openAt(page, MON(9));
    await expect.poll(() => syncText(page)).toBe(DENIED);
    const res = await spinTo(page, "Gulasch");
    expect(res.name).toBe("Gulasch");
    await expect.poll(() => syncText(page)).toBe(DENIED);
    expect(await planText(page)).toBe("📅 Heute gibt's: 🍲 Gulasch");
  });

  test("Kaputte oder bösartige Daten aus der Datenbank richten keinen Schaden an", async ({ page, openAt, db }) => {
    db.days = {
      "2026-12-07": { n: "<img src=x onerror=window.__pwned=1>", t: "abc", s: 1e9, x: { a: 5, b: "Gulasch" }, extra: 1 },
      "2026-12-08": "nur ein Text",
      "2026-12-01": { n: "Milchreis", t: 5, x: ["<b>fett</b>", 7, null], d: "ja" },
      "2026-12-02": { n: "Lasagne".repeat(20), t: 3 },
      "2026-11-30": null,
      "evil": { n: "Gulasch", t: 1 },
      "2026-13-45": { n: "Gulasch", t: 1 },
    };
    await openAt(page, MON(9));
    await expect.poll(() => syncText(page)).toBe(OK);
    expect(await page.evaluate(() => window.__pwned)).toBeUndefined();
    expect(await page.locator("img, b").count()).toBe(0);
    expect((await chips(page)).map((c) => c.text)).toEqual(["🍚 Milchreis"]);
    const local = await days(page);
    expect(Object.keys(local).sort()).toEqual(["2026-12-01", "2026-12-02", "2026-12-07"]);
    for (const r of Object.values(local)) {
      expect(typeof r.n).toBe("string");
      expect(r.n.length).toBeLessThanOrEqual(60);
      expect(r.s).toBeLessThanOrEqual(99);
      expect(r.x.every((v) => typeof v === "string")).toBe(true);
    }
    // Weiterdrehen und Hochladen muss trotzdem regelkonform klappen (sonst schlägt der Test am Ende fehl)
    const res = await spinTo(page, "Kartoffelsuppe");
    expect(res.name).toBe("Kartoffelsuppe");
    await expect.poll(() => db.days["2026-12-07"].n).toBe("Kartoffelsuppe");
  });

  test("Alte Einträge vom früheren Joker „Doppelt Nachtisch“ stören nicht und lösen kein Hochladen aus", async ({ page, openAt, db }) => {
    db.days = {
      "2026-12-01": { n: "Lasagne", t: 5, s: 1, d: 1, x: ["Doppelt Nachtisch", "Lasagne"] },
      "2026-12-02": { n: "Doppelt Nachtisch", t: 6, s: 1, d: 1, x: ["Doppelt Nachtisch"] },
    };
    await openAt(page, MON(9));
    await expect.poll(() => syncText(page)).toBe(OK);
    expect((await chips(page)).map((c) => c.text), "unbekannter Joker wird übersprungen").toEqual(["🥧 Lasagne"]);
    expect(db.requests.filter((q) => q.startsWith("PUT")), "nichts wird umgeschrieben").toEqual([]);
    const res = await spinTo(page, "Gulasch");
    expect(res.quip).not.toContain("Nachtisch");
    await expect.poll(() => db.days["2026-12-07"]).toBeTruthy();
    expect(db.requests.filter((q) => q.startsWith("PUT"))).toEqual(["PUT /oma-heidi/days/2026-12-07.json"]);
  });

  test("Viele Tage auf dem Server: nur die letzten 150 werden geladen", async ({ page, openAt, db }) => {
    const d = new Date(2025, 0, 6);
    while (d < new Date(2026, 11, 7)) {
      if ([1, 2, 3].includes(d.getDay())) {
        const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        db.days[k] = { n: "Gulasch", t: d.getTime(), s: 1, x: ["Gulasch"] };
      }
      d.setDate(d.getDate() + 1);
    }
    expect(Object.keys(db.days).length).toBeGreaterThan(150);
    await openAt(page, MON(9));
    await expect.poll(() => syncText(page)).toBe(OK);
    expect(db.requests.some((q) => q.includes("limitToLast=150"))).toBe(true);
    expect(Object.keys(await days(page)).length).toBe(150);
  });

  test("Die Seite spricht nur mit erlaubten Adressen", async ({ page, openAt }) => {
    const hosts = new Set();
    page.on("request", (r) => { const u = new URL(r.url()); if (/^https?:$/.test(u.protocol)) hosts.add(u.host); });
    await openAt(page, MON(9));
    await spinTo(page, "Gulasch");
    await page.clock.fastForward(61_000);
    const allowed = ["127.0.0.1:4173", DB_HOST, "fonts.googleapis.com", "fonts.gstatic.com"];
    expect([...hosts].filter((h) => !allowed.includes(h))).toEqual([]);
  });
});
