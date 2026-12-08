// Plan („Heute gibt's …“), Verlauf-Chips, von Hand ändern, Datums-Sprüche
const { test, expect, D, spinTo, days, setDays, planText, chips, closeCard } = require("./helpers");

const rec = (n, extra = {}) => ({ n, t: 1, s: 1, x: [n], ...extra });
const pickerTitle = (page) => page.locator("#pickerTitle").textContent();
const pickerOpen = (page) => page.evaluate(() => document.getElementById("picker").classList.contains("show"));

// Verlauf vor dem Öffnen hinterlegen
async function openWith(page, openAt, time, data) {
  await openAt(page, time);
  await setDays(page, data);
  return openAt(page, time, { reload: true });
}

test.describe("Plan oben", () => {
  test("Ohne Ergebnis: Begrüßung statt Plan", async ({ page, openAt }) => {
    await openAt(page, D(2026, 12, 7, 10));
    await expect(page.locator("#sub")).toBeVisible();
    expect(await planText(page)).toBeNull();
    expect(await chips(page)).toEqual([]);
    await expect(page.locator("#historyHint")).toBeHidden();
  });

  const cases = [
    ["Montag 10 Uhr → heute", D(2026, 12, 7, 10), "2026-12-07", "📅 Heute gibt's:"],
    ["Sonntagabend → morgen (Montag)", D(2026, 12, 6, 19), "2026-12-07", "📅 Morgen gibt's:"],
    ["Montag 15 Uhr → morgen (Dienstag)", D(2026, 12, 7, 15), "2026-12-08", "📅 Morgen gibt's:"],
    ["Mittwoch 15 Uhr → Montag", D(2026, 12, 9, 15), "2026-12-14", "📅 Montag gibt's:"],
    ["Donnerstag → Montag", D(2026, 12, 10, 9), "2026-12-14", "📅 Montag gibt's:"],
  ];
  for (const [label, time, key, head] of cases) {
    test(`Drehen ${label}`, async ({ page, openAt }) => {
      await openAt(page, time);
      await spinTo(page, "Gulasch");
      await closeCard(page);
      expect(await planText(page)).toBe(`${head} 🍲 Gulasch`);
      await expect(page.locator("#sub")).toBeHidden();
      expect(Object.keys(await days(page))).toEqual([key]);
    });
  }

  test("Nochmal drehen ersetzt den Plan (das letzte Drehen gilt)", async ({ page, openAt }) => {
    await openAt(page, D(2026, 12, 7, 10));
    await spinTo(page, "Gulasch");
    await spinTo(page, "Lasagne", { via: "againBtn" });
    await closeCard(page);
    expect(await planText(page)).toBe("📅 Heute gibt's: 🥧 Lasagne");
  });

  test("Um 14 Uhr springt der Plan von allein auf den nächsten Essenstag", async ({ page, openAt }) => {
    await openWith(page, openAt, D(2026, 12, 7, 13, 58), { "2026-12-07": rec("Gulasch"), "2026-12-08": rec("Lasagne") });
    expect(await planText(page)).toBe("📅 Heute gibt's: 🍲 Gulasch");
    expect(await chips(page)).toEqual([]);
    await page.clock.fastForward(3 * 60_000);
    expect(await planText(page)).toBe("📅 Morgen gibt's: 🥧 Lasagne");
    expect((await chips(page)).map((c) => c.text)).toEqual(["🍲 Gulasch"]);
  });

  test("Mitternacht: aus „Morgen“ wird „Heute“", async ({ page, openAt }) => {
    await openWith(page, openAt, D(2026, 12, 6, 23, 58), { "2026-12-07": rec("Gulasch") });
    expect(await planText(page)).toBe("📅 Morgen gibt's: 🍲 Gulasch");
    await page.clock.fastForward(3 * 60_000);
    expect(await planText(page)).toBe("📅 Heute gibt's: 🍲 Gulasch");
  });
});

test.describe("Von Hand ändern", () => {
  const titleCases = [
    ["Montag 10 Uhr", D(2026, 12, 7, 10), "2026-12-07", "Was gibt's heute?"],
    ["Sonntagabend", D(2026, 12, 6, 19), "2026-12-07", "Was gibt's morgen?"],
    ["Mittwoch 15 Uhr", D(2026, 12, 9, 15), "2026-12-14", "Was gibt's am Montag?"],
  ];
  for (const [label, time, key, title] of titleCases) {
    test(`Auswahl-Titel passt (${label})`, async ({ page, openAt }) => {
      await openWith(page, openAt, time, { [key]: rec("Gulasch") });
      await page.click("#planEdit");
      expect(await pickerOpen(page)).toBe(true);
      expect(await pickerTitle(page)).toBe(title);
    });
  }

  test("Auswahl zeigt alle Gerichte (ohne Joker), das aktuelle ist markiert", async ({ page, openAt }) => {
    await openWith(page, openAt, D(2026, 12, 7, 10), { "2026-12-07": rec("Gulasch") });
    await page.click("#planEdit");
    const picks = await page.locator("#pickerGrid .pick").allTextContents();
    expect(picks).toHaveLength(21);
    expect(picks.join()).not.toMatch(/Oma entscheidet|Wunschessen|Opa|Nachtisch/);
    await expect(page.locator("#pickerGrid .pick.current")).toHaveText("🍲 Gulasch");
  });

  test("Gericht wählen → Plan, Speicher und Datenbank sind aktuell", async ({ page, openAt, db }) => {
    await openWith(page, openAt, D(2026, 12, 7, 10), { "2026-12-07": rec("Gulasch") });
    await page.click("#planEdit");
    await page.locator("#pickerGrid .pick", { hasText: "Reiberdatschi" }).click();
    expect(await pickerOpen(page)).toBe(false);
    expect(await planText(page)).toBe("📅 Heute gibt's: 🍎 Reiberdatschi");
    const r = (await days(page))["2026-12-07"];
    expect(r).toMatchObject({ n: "Reiberdatschi", s: 1, x: ["Gulasch", "Reiberdatschi"] });
    expect(r.t).toBeGreaterThan(1);
    await expect.poll(() => db.days["2026-12-07"] && db.days["2026-12-07"].n).toBe("Reiberdatschi");
    await expect.poll(async () => (await days(page))["2026-12-07"].p, "als hochgeladen markiert").toBeUndefined();
  });

  for (const how of ["X-Knopf", "Tippen daneben", "Escape-Taste"]) {
    test(`Auswahl schließen per ${how} ändert nichts`, async ({ page, openAt }) => {
      await openWith(page, openAt, D(2026, 12, 7, 10), { "2026-12-07": rec("Gulasch") });
      await page.click("#planEdit");
      if (how === "X-Knopf") await page.click("#pickerClose");
      if (how === "Tippen daneben") await page.mouse.click(5, 5);
      if (how === "Escape-Taste") await page.keyboard.press("Escape");
      expect(await pickerOpen(page)).toBe(false);
      expect(await planText(page)).toBe("📅 Heute gibt's: 🍲 Gulasch");
      expect((await days(page))["2026-12-07"].t).toBe(1);
    });
  }
});

test.describe("Verlauf (Chips unten)", () => {
  const history = {
    "2026-11-30": rec("Schnitzel"),
    "2026-12-01": rec("Milchreis"),
    "2026-12-02": rec("Lasagne", { d: 1 }),   // alter Eintrag mit „Doppelt Nachtisch“ – 🍰 wird nicht mehr gezeigt
    "2026-12-05": rec("Gulasch"),        // Samstag – kein Essenstag
    "2026-12-07": rec("Kartoffelsuppe"),
    "2026-12-08": rec("Bolognese"),      // kommender Essenstag – gehört in den Plan, nicht in den Verlauf
  };

  test("höchstens 3, neueste zuerst, nur echte Essenstage, nicht der kommende Tag", async ({ page, openAt }) => {
    await openWith(page, openAt, D(2026, 12, 7, 16), history);
    expect(await chips(page)).toEqual([
      { text: "🥔 Kartoffelsuppe", date: "Mo., 7.12.", day: "2026-12-07" },
      { text: "🥧 Lasagne", date: "Mi., 2.12.", day: "2026-12-02" },
      { text: "🍚 Milchreis", date: "Di., 1.12.", day: "2026-12-01" },
    ]);
    expect(await planText(page)).toBe("📅 Morgen gibt's: 🍝 Bolognese");
    await expect(page.locator("#historyHint")).toBeVisible();
  });

  test("Chip antippen → vergangenen Tag korrigieren", async ({ page, openAt, db }) => {
    await openWith(page, openAt, D(2026, 12, 7, 16), history);
    await page.locator('#chips .chip[data-day="2026-12-01"]').click();
    expect(await pickerTitle(page)).toBe("Was gab's am Di., 1.12.?");
    await expect(page.locator("#pickerGrid .pick.current")).toHaveText("🍚 Milchreis");
    await page.locator("#pickerGrid .pick", { hasText: "Fischstäbchen" }).click();
    expect((await chips(page))[2]).toEqual({ text: "🐟 Fischstäbchen", date: "Di., 1.12.", day: "2026-12-01" });
    await expect.poll(() => db.days["2026-12-01"] && db.days["2026-12-01"].n).toBe("Fischstäbchen");
  });

  test("Korrektur wirkt auf die Sperre fürs nächste Drehen", async ({ page, openAt }) => {
    await openWith(page, openAt, D(2026, 12, 9, 9), { "2026-12-07": rec("Kartoffelsuppe"), "2026-12-08": rec("Bolognese") });
    await page.locator('#chips .chip[data-day="2026-12-08"]').click();
    await page.locator("#pickerGrid .pick", { hasText: /^🥞 Pfannkuchen$/ }).click();
    const c = await page.evaluate(() => {
      window.__seed(1);
      const out = {};
      for (let i = 0; i < 3000; i++) { const n = window.__omaRad.ITEMS[window.__omaRad.pickIndex()].name; out[n] = (out[n] || 0) + 1; }
      return out;
    });
    expect(c["Pfannkuchen"] || 0).toBe(0);
    expect(c["Kartoffelsuppe"] || 0).toBe(0);
    expect(c["Bolognese"] || 0, "wurde ja doch nicht gegessen").toBeGreaterThan(0);
  });

  test("„Kein Oma-Essen“: bleibt sichtbar und lässt sich zurückändern", async ({ page, openAt }) => {
    await openWith(page, openAt, D(2026, 12, 7, 16), history);
    await page.locator('#chips .chip[data-day="2026-12-02"]').click();
    await page.click("#pickerNone");
    expect((await chips(page))[1]).toEqual({ text: "🚫 Kein Oma-Essen", date: "Mi., 2.12.", day: "2026-12-02" });
    expect((await days(page))["2026-12-02"]).toMatchObject({ n: "" });
    // aus Versehen? Einfach nochmal antippen
    await page.locator('#chips .chip[data-day="2026-12-02"]').click();
    await expect(page.locator("#pickerGrid .pick.current")).toHaveCount(0);
    await page.locator("#pickerGrid .pick", { hasText: "Lasagne" }).click();
    expect((await chips(page))[1]).toEqual({ text: "🥧 Lasagne", date: "Mi., 2.12.", day: "2026-12-02" });
  });

  test("Unbekannte (z. B. umbenannte) Gerichte werden übersprungen statt Fehler", async ({ page, openAt }) => {
    await openWith(page, openAt, D(2026, 12, 9, 9), { "2026-12-07": rec("Spinat mit Butter"), "2026-12-08": rec("Gulasch") });
    expect((await chips(page)).map((c) => c.text)).toEqual(["🍲 Gulasch"]);
    const res = await spinTo(page, "Kaspressknödel");
    expect(res.name).toBe("Kaspressknödel");
  });
});

test.describe("Sprüche unterm Rad (Datum)", () => {
  // [Zeitpunkt, Spruch, Adventskalender-Schild (null = kein Tagesspruch)]
  const notes = [
    [D(2026, 12, 6, 10), "Nikolaus und 2. Advent! 🎅 Stiefel geputzt?", "Türchen 6"],
    [D(2027, 12, 6, 10), "Heut ist Nikolaus! 🎅 Stiefel geputzt?", "Türchen 6"],
    [D(2026, 12, 7, 10), "Noch 17× schlafen bis Heiligabend 🎁", "Türchen 7"],
    [D(2026, 12, 13, 10), "3. Advent 🕯️🕯️🕯️ – noch 11× schlafen!", "Türchen 13"],
    [D(2026, 12, 23, 10), "Nur noch 1× schlafen bis Heiligabend! 🎁", "Türchen 23"],
    [D(2026, 12, 24, 10), "Heute ist Heiligabend! 🎄✨", "Türchen 24"],
    [D(2026, 12, 25, 10), "Frohe Weihnachten! 🎄", "1. Weihnachtstag"],
    [D(2026, 12, 26, 10), "Frohe Weihnachten! 🎄", "2. Weihnachtstag"],
    [D(2026, 12, 29, 10), "Guten Rutsch – und guten Appetit! 🎆", "Zwischen den Jahren"],
    [D(2026, 12, 31, 10), "Guten Rutsch – und guten Appetit! 🎆", "Silvester"],
    [D(2027, 1, 3, 10), "Frohes neues Jahr! 🍀", "Neues Jahr"],
    [D(2027, 1, 7, 10), "Guten Appetit! 😋", null],
    [D(2027, 2, 10, 10), "Guten Appetit! 😋", null],
    [D(2027, 11, 30, 10), "Guten Appetit! 😋", null],
  ];
  for (const [time, text, tag] of notes) {
    test(`${time.toLocaleDateString("de-DE")}: ${text}`, async ({ page, openAt }) => {
      await openAt(page, time);
      await expect(page.locator("#note")).toHaveText(text);
      if (tag) {
        await expect(page.locator("#daily")).toBeVisible();
        await expect(page.locator("#dailyTag")).toHaveText(tag);
        await expect(page.locator("#dailyText")).not.toBeEmpty();
      } else {
        await expect(page.locator("#daily")).toBeHidden();
      }
    });
  }

  test("Heute (7.12.): Türchen 7 mit eigenem Spruch", async ({ page, openAt }) => {
    await openAt(page, D(2026, 12, 7, 10));
    await expect(page.locator("#daily")).toHaveText("Türchen 7Wissenschaftlich bewiesen: Bei Oma schmeckt alles doppelt so gut. 🔬");
  });

  test("Adventssonntage stimmen auch in anderen Jahren", async ({ page, openAt }) => {
    await openAt(page, D(2026, 12, 7, 10));
    const advent = await page.evaluate(() => {
      const a = (y, m, d) => window.__omaRad.adventOf(new Date(y, m - 1, d, 10));
      return {
        y2026: [a(2026, 12, 6), a(2026, 12, 13), a(2026, 12, 20), a(2026, 12, 7), a(2026, 11, 29)],
        // 2028 ist Heiligabend selbst ein Sonntag → 3. Advent am 17.12., der 24. zählt als Heiligabend
        y2028: [a(2028, 12, 3), a(2028, 12, 10), a(2028, 12, 17), a(2028, 12, 24), a(2028, 12, 31)],
        // 2027 ist Heiligabend ein Freitag → 1. Advent im November, im Dezember nur 2.–4.
        y2027: [a(2027, 12, 5), a(2027, 12, 12), a(2027, 12, 19), a(2027, 12, 26)],
      };
    });
    expect(advent).toEqual({ y2026: [2, 3, 4, 0, 0], y2028: [1, 2, 3, 0, 0], y2027: [2, 3, 4, 0] });
  });

  test("Spruch und Türchen wechseln um Mitternacht von allein", async ({ page, openAt }) => {
    await openAt(page, D(2026, 12, 23, 23, 59, 30));
    await expect(page.locator("#note")).toHaveText("Nur noch 1× schlafen bis Heiligabend! 🎁");
    await expect(page.locator("#dailyTag")).toHaveText("Türchen 23");
    await page.clock.fastForward(61_000);
    await expect(page.locator("#note")).toHaveText("Heute ist Heiligabend! 🎄✨");
    await expect(page.locator("#dailyTag")).toHaveText("Türchen 24");
  });
});
