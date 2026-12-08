// Robustheit: kaputter/voller/gesperrter Speicher, Neuladen mitten im Drehen, Dauer-Drehen
const { test, expect, D, spin, spinTo, waitForResult, days, setDays, planText, closeCard } = require("./helpers");

const MONDAY = D(2026, 12, 7, 10);
const KEY = "omaHeidi.plan.v2";

async function withStorage(page, openAt, value) {
  await openAt(page, MONDAY);
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, value]);
  return openAt(page, MONDAY, { reload: true });
}

test.describe("Kaputter Speicher auf dem Handy", () => {
  test("Unlesbarer Speicher → Seite startet frisch und dreht", async ({ page, openAt }) => {
    await withStorage(page, openAt, "{kaputt");
    expect(await planText(page)).toBeNull();
    const res = await spinTo(page, "Gulasch");
    expect(res.name).toBe("Gulasch");
    expect(Object.keys(await days(page))).toEqual(["2026-12-07"]);
  });

  test("Kaputte Daten aller Art → kein Absturz, Rad dreht", async ({ page, openAt, db }) => {
    const variants = [
      ["leere Einträge", { "2026-12-07": null, "2026-12-01": null }],
      ["falsche Typen", { "2026-12-07": "Gulasch", "2026-12-01": 5, "2026-12-02": [1, 2] }],
      ["halbe Einträge", { "2026-12-07": { x: "kein Array", s: "viel" }, "2026-12-01": { n: 7 } }],
      ["fremde Schlüssel", { hallo: { n: "Gulasch", t: 1 }, "2026-02-31": { n: "Lasagne", t: 1 } }],
      ["eine Liste statt Objekt", [1, 2, 3]],
      ["nur eine Zahl", 42],
    ];
    for (const [label, value] of variants) {
      db.days = {}; // jede Variante startet ohne gemeinsamen Verlauf
      await withStorage(page, openAt, JSON.stringify(value));
      const res = await spinTo(page, "Kartoffelsuppe");
      expect(res.name, label).toBe("Kartoffelsuppe");
      await closeCard(page);
      expect(await planText(page), label).toBe("📅 Heute gibt's: 🥔 Kartoffelsuppe");
    }
  });

  test("Halber Eintrag „Gulasch“ für heute wird trotzdem angezeigt und gesperrt", async ({ page, openAt }) => {
    await withStorage(page, openAt, JSON.stringify({ "2026-12-07": { n: "Gulasch" } }));
    expect(await planText(page)).toBe("📅 Heute gibt's: 🍲 Gulasch");
    const res = await spinTo(page, "Lasagne", { via: "spinBtn" });
    expect(res.name).toBe("Lasagne");
  });
});

test.describe("Gesperrter oder voller Speicher", () => {
  test("Speicher komplett gesperrt (z. B. strenger Privatmodus) → Rad dreht trotzdem", async ({ page, context, openAt }) => {
    await context.addInitScript(() => {
      try {
        Object.defineProperty(window, "localStorage", { configurable: true, get() { throw new Error("SecurityError: gesperrt"); } });
      } catch (e) {
        Storage.prototype.getItem = Storage.prototype.setItem = function () { throw new Error("SecurityError: gesperrt"); };
      }
    });
    await openAt(page, MONDAY);
    const r = await page.evaluate(() => {
      const { ITEMS, pickIndex } = window.__omaRad;
      return ITEMS[pickIndex()].name.length > 0;
    });
    expect(r).toBe(true);
    await page.evaluate(() => document.getElementById("spinBtn").click());
    expect((await waitForResult(page)).shown).toBe(true);
  });

  test("Speicher voll → Rad dreht, Ergebnis wird angezeigt", async ({ page, context, openAt }) => {
    await context.addInitScript(() => {
      Storage.prototype.setItem = function () { throw new DOMException("voll", "QuotaExceededError"); };
    });
    await openAt(page, MONDAY);
    await page.evaluate(() => document.getElementById("spinBtn").click());
    const res = await waitForResult(page);
    expect(res.shown).toBe(true);
    expect(res.name).not.toBe("…");
  });
});

test.describe("Ungewöhnliche Bedienung", () => {
  test("Neu laden mitten im Drehen → nichts hängt, nichts halb gespeichert", async ({ page, openAt }) => {
    await openAt(page, MONDAY);
    await page.evaluate(() => document.getElementById("spinBtn").click());
    await page.clock.runFor(500);
    await expect(page.locator("#spinBtn")).toBeDisabled();   // dreht gerade
    await openAt(page, MONDAY, { reload: true });
    await expect(page.locator("#spinBtn")).toBeEnabled();
    await expect(page.locator("#spinBtn")).toHaveText("🎄 Rad drehen!");
    expect(await days(page)).toEqual({});
    const res = await spinTo(page, "Gulasch");
    expect(res.name).toBe("Gulasch");
  });

  test("Escape während des Drehens stört nicht", async ({ page, openAt }) => {
    await openAt(page, MONDAY);
    await page.evaluate(() => document.getElementById("spinBtn").click());
    await page.clock.runFor(500);
    await page.keyboard.press("Escape");
    expect((await waitForResult(page)).shown).toBe(true);
  });

  test("Dauer-Drehen am selben Tag (über 100×): immer ein Ergebnis, Datenbank-Regeln eingehalten", async ({ page, openAt, db }) => {
    await openAt(page, MONDAY);
    const all = await page.evaluate(() => window.__omaRad.ITEMS.map((x) => x.name));
    await setDays(page, { "2026-12-07": { n: "Kartoffelsuppe", t: 1, s: 98, x: all.slice(-30), p: 1 } });
    await openAt(page, MONDAY, { reload: true });
    await page.evaluate(() => window.__seed(17));
    for (let i = 0; i < 3; i++) {
      const res = await spin(page, { via: i ? "againBtn" : "spinBtn" });
      expect(res.shown).toBe(true);
      expect(res.verdict).toBe("Oma Heidi sieht alles 👀 Letztes Wort:");
    }
    await expect.poll(() => db.days["2026-12-07"] && db.days["2026-12-07"].s).toBe(99);
    expect(db.days["2026-12-07"].x.length).toBeLessThanOrEqual(30);
  });

  test("Viele Tage gespeichert → Speicher bleibt bei 150 Tagen", async ({ page, openAt }) => {
    await openAt(page, MONDAY);
    await page.evaluate(() => {
      const d = {};
      const t = new Date(2024, 0, 1);
      for (let i = 0; i < 400; i++) {
        const k = window.__omaRad.dayKeyOf(t.getTime());
        d[k] = { n: "Gulasch", t: 1, s: 1, x: ["Gulasch"] };
        t.setDate(t.getDate() + 1);
      }
      window.__omaRad.saveDays(d);
    });
    expect(Object.keys(await days(page)).length).toBe(150);
    await spinTo(page, "Lasagne");
    const keys = Object.keys(await days(page)).sort();
    expect(keys.length).toBe(150);
    expect(keys[keys.length - 1]).toBe("2026-12-07");
  });
});
