// Ergebnis-Karte: Texte, WhatsApp, Schließen, Nachdreh-Sprüche, Joker, neues Gericht
const { test, expect, D, spinTo, randomFor, days, setDays, planText, closeCard } = require("./helpers");

const MONDAY = D(2026, 12, 7, 10);
const rec = (n) => ({ n, t: 1, s: 1, x: [n] });

test.describe("Ergebnis-Karte", () => {
  test("zeigt Gericht, Emoji, Spruch, Tag und einen passenden WhatsApp-Text", async ({ page, openAt }) => {
    await openAt(page, MONDAY);
    const res = await spinTo(page, "Kaspressknödel");
    expect(res.shown).toBe(true);
    expect(res.verdict).toBe("Das Christkind hat entschieden:");
    expect(res.name).toBe("Kaspressknödel");
    expect(res.emoji).toBe("🧀");
    expect(res.quip).toBe("Käse, Knödel, Tirol – was will man mehr?");
    expect(res.forDay).toBe("📅 Für heute");
    expect(res.meatNote, "kein Fleisch-Nachbartag → kein Hinweis").toBeNull();
    expect(res.waHidden).toBe(false);
    expect(res.againHidden).toBe(false);
    expect(res.wa).toContain("Oma Heidis Weihnachts-Kochstube hat entschieden");
    expect(res.wa).toContain("📅 Heute: 🧀 *Kaspressknödel* 🧀");
    expect(res.wa).toContain("„Käse, Knödel, Tirol – was will man mehr?“");
    expect(res.wa).toMatch(/Selber drehen 👉 http:\/\/127\.0\.0\.1:4173\/$/);
    expect(res.wa).not.toContain("Nachtisch");
    await expect(page.locator("#waBtn")).toHaveAttribute("target", "_blank");
    await expect(page.locator("#live")).toHaveText("Heute gibt's Kaspressknödel.");
  });

  const dayCases = [
    ["Sonntagabend", D(2026, 12, 6, 19), "📅 Für morgen", "📅 Morgen:"],
    ["Mittwochnachmittag", D(2026, 12, 9, 15), "📅 Für Montag, 14.12.", "📅 Montag:"],
    ["Freitag", D(2026, 12, 11, 12), "📅 Für Montag, 14.12.", "📅 Montag:"],
  ];
  for (const [label, time, forDay, waDay] of dayCases) {
    test(`Tag stimmt: ${label}`, async ({ page, openAt }) => {
      await openAt(page, time);
      const res = await spinTo(page, "Gulasch");
      expect(res.forDay).toBe(forDay);
      expect(res.wa).toContain(`${waDay} 🍲 *Gulasch* 🍲`);
    });
  }

  test("schließen per X-Knopf, Tippen daneben und Escape-Taste", async ({ page, openAt }) => {
    await openAt(page, MONDAY);
    for (const [how, dish] of [["X-Knopf", "Gulasch"], ["Tippen daneben", "Lasagne"], ["Escape-Taste", "Kartoffelsuppe"]]) {
      await spinTo(page, dish);
      if (how === "X-Knopf") await page.click("#closeBtn");
      if (how === "Tippen daneben") await page.mouse.click(5, 5);
      if (how === "Escape-Taste") await page.keyboard.press("Escape");
      await expect(page.locator("#overlay"), how).not.toHaveClass(/show/);
      await expect(page.locator("#overlay"), how).toHaveAttribute("aria-hidden", "true");
      await expect(page.locator("#spinBtn"), how).toBeEnabled();
    }
  });

  test("Tippen auf die Karte selbst schließt sie nicht", async ({ page, openAt }) => {
    await openAt(page, MONDAY);
    await spinTo(page, "Gulasch");
    await page.click("#quip");
    await expect(page.locator("#overlay")).toHaveClass(/show/);
  });

  test("Nachdrehen: Sprüche werden frecher – und bleiben dann beim letzten", async ({ page, openAt }) => {
    await openAt(page, MONDAY);
    const want = [
      ["Gulasch", "Das Christkind hat entschieden:"],
      ["Lasagne", "Na gut, zweiter Versuch …"],
      ["Kartoffelsuppe", "Dritter Versuch?! Jetzt gilt's aber:"],
      ["Milchreis", "Oma Heidi sieht alles 👀 Letztes Wort:"],
      ["Bolognese", "Oma Heidi sieht alles 👀 Letztes Wort:"],
    ];
    for (const [i, [dish, verdict]] of want.entries()) {
      const res = await spinTo(page, dish, { via: i ? "againBtn" : "spinBtn" });
      expect(res.verdict, `Versuch ${i + 1}`).toBe(verdict);
    }
    const rec = (await days(page))["2026-12-07"];
    expect(rec.n, "das letzte Ergebnis gilt").toBe("Bolognese");
    expect(rec.s).toBe(5);
    expect(rec.x).toEqual(["Gulasch", "Lasagne", "Kartoffelsuppe", "Milchreis", "Bolognese"]);
    expect(await planText(page)).toBe("📅 Heute gibt's: 🍝 Bolognese");
  });

  test("Fleischpause: Hinweis auf der Karte, wenn der Nachbartag schon Fleisch hat", async ({ page, openAt }) => {
    await openAt(page, D(2026, 12, 8, 10)); // Dienstag, Montag gab's Gulasch
    await setDays(page, { "2026-12-07": rec("Gulasch") });
    expect(await randomFor(page, "Schnitzel"), "Fleisch ist heute nicht auslosbar").toBeNull();
    let res = await spinTo(page, "Kaspressknödel");
    expect(res.meatNote).toBe("🥦 Fleischpause – am Montag gab's schon Gulasch!");
    res = await spinTo(page, "Oma entscheidet", { via: "againBtn" });
    expect(res.meatNote, "beim Joker kein Hinweis").toBeNull();

    // Sonntagabend: Dienstag ist schon geplant (Schnitzel) → Montag wird fleischlos
    await openAt(page, D(2026, 12, 13, 19), { reload: true });
    await setDays(page, { "2026-12-15": rec("Schnitzel") });
    res = await spinTo(page, "Milchreis");
    expect(res.forDay).toBe("📅 Für morgen");
    expect(res.meatNote).toBe("🥦 Fleischpause – am Dienstag gibt's schon Schnitzel!");
  });
});

test.describe("Joker", () => {
  const cases = [
    ["Oma entscheidet", "👵"],
    ["Opa wünscht sich was", "👴"],
  ];
  for (const [name, e] of cases) {
    test(`${name}: Joker-Karte, WhatsApp-Text und Plan`, async ({ page, openAt }) => {
      await openAt(page, MONDAY);
      const res = await spinTo(page, name);
      expect(res.verdict).toBe("🃏 JOKER! 🃏");
      expect(res.name).toBe(name);
      expect(await page.locator("#dishName").textContent()).toBe(name + "!");
      expect(res.emoji).toBe(e);
      expect(res.wa).toContain(`📅 Heute: 🃏 Joker: ${e} *${name}*!`);
      expect(res.waHidden).toBe(false);
      expect(res.againHidden).toBe(false);
      await expect(page.locator("#live")).toHaveText(`Joker: ${name}.`);
      await closeCard(page);
      expect(await planText(page)).toBe(`📅 Heute gibt's: ${e} ${name}`);
      await expect(page.locator("#spinBtn")).toHaveText("🎄 Rad drehen!");
    });
  }

  test("Opa-Joker: Spruch passt zu Opa", async ({ page, openAt }) => {
    await openAt(page, MONDAY);
    const res = await spinTo(page, "Opa wünscht sich was");
    expect(res.quip).toContain("Opa");
    expect(await page.evaluate(() => window.__omaRad.ITEMS.find((x) => x.name === "Opa wünscht sich was").short)).toBe("Opas Wunsch");
  });

  test("Nach einem Joker kann man von Hand eintragen, was es wirklich gibt", async ({ page, openAt }) => {
    await openAt(page, MONDAY);
    await spinTo(page, "Oma entscheidet");
    await closeCard(page);
    await page.click("#planEdit");
    await page.locator("#pickerGrid .pick", { hasText: "Leberknödelsuppe" }).click();
    expect(await planText(page)).toBe("📅 Heute gibt's: 🥣 Leberknödelsuppe");
  });
});

test.describe("Neues Gericht und entfernter Joker", () => {
  test("Nudelauflauf kann gedreht werden", async ({ page, openAt }) => {
    await openAt(page, MONDAY);
    const res = await spinTo(page, "Nudelauflauf");
    expect(res.name).toBe("Nudelauflauf");
    expect(res.emoji).toBe("🍜");
    expect(res.verdict).toBe("Das Christkind hat entschieden:");
    expect(res.quip).toBe("Oben knusprig, unten Nudeln – ums Eckstück wird gestritten.");
    expect(res.wa).toContain("📅 Heute: 🍜 *Nudelauflauf* 🍜");
    await closeCard(page);
    expect(await planText(page)).toBe("📅 Heute gibt's: 🍜 Nudelauflauf");
  });

  test("„Doppelt Nachtisch“ gibt es nicht mehr – auch kein Knopf „Hauptspeise drehen“", async ({ page, openAt }) => {
    await openAt(page, MONDAY);
    expect(await page.evaluate(() => window.__omaRad.ITEMS.some((x) => x.name === "Doppelt Nachtisch"))).toBe(false);
    await expect(page.locator("#mainBtn")).toHaveCount(0);
    await expect(page.locator("body")).not.toContainText("Hauptspeise drehen");
    const c = await page.evaluate(() => {
      window.__seed(8);
      const out = {};
      for (let i = 0; i < 20000; i++) { const n = window.__omaRad.ITEMS[window.__omaRad.pickIndex()].name; out[n] = (out[n] || 0) + 1; }
      return out;
    });
    expect(c["Doppelt Nachtisch"] || 0).toBe(0);
  });

  test("Alter Nachtisch-Eintrag für heute: Plan ohne 🍰, Rad dreht ganz normal (auch Joker)", async ({ page, openAt }) => {
    await openAt(page, MONDAY);
    await setDays(page, { "2026-12-07": { n: "Gulasch", t: 1, s: 1, d: 1, x: ["Doppelt Nachtisch", "Gulasch"] } });
    await openAt(page, MONDAY, { reload: true });
    expect(await planText(page)).toBe("📅 Heute gibt's: 🍲 Gulasch");
    await expect(page.locator("#spinBtn")).toHaveText("🎄 Rad drehen!");
    const res = await spinTo(page, "Oma entscheidet");
    expect(res.verdict).toBe("🃏 JOKER! 🃏");
    expect(res.quip).not.toContain("Nachtisch");
    expect(res.waHidden).toBe(false);
    expect(res.againHidden).toBe(false);
    const rec = (await days(page))["2026-12-07"];
    expect(rec).toMatchObject({ n: "Oma entscheidet", s: 2 });
    expect("d" in rec, "kein Nachtisch-Feld mehr").toBe(false);
  });

  test("Alter Eintrag „Doppelt Nachtisch“ (Hauptspeise fehlte noch): Begrüßung statt Plan, Drehen klappt", async ({ page, openAt }) => {
    await openAt(page, MONDAY);
    await setDays(page, { "2026-12-07": { n: "Doppelt Nachtisch", t: 1, s: 1, d: 1, x: ["Doppelt Nachtisch"] } });
    await openAt(page, MONDAY, { reload: true });
    expect(await planText(page)).toBeNull();
    await expect(page.locator("#sub")).toBeVisible();
    await expect(page.locator("#spinBtn")).toHaveText("🎄 Rad drehen!");
    const res = await spinTo(page, "Lasagne");
    expect(res.name).toBe("Lasagne");
    expect(res.wa).not.toContain("Nachtisch");
  });
});
