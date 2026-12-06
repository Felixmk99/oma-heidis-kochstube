// Ergebnis-Karte: Texte, WhatsApp, Schließen, Nachdreh-Sprüche, Joker, Doppelt Nachtisch
const { test, expect, D, spin, spinTo, days, planText, closeCard, readResult } = require("./helpers");

const MONDAY = D(2026, 12, 7, 10);
const JOKERS = ["Oma entscheidet", "Wunschessen", "Opa wünscht sich was", "Doppelt Nachtisch"];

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
    expect(res.waHidden).toBe(false);
    expect(res.againHidden).toBe(false);
    expect(res.mainHidden).toBe(true);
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

  for (const how of ["X-Knopf", "Tippen daneben", "Escape-Taste"]) {
    test(`schließen per ${how}`, async ({ page, openAt }) => {
      await openAt(page, MONDAY);
      await spinTo(page, "Gulasch");
      if (how === "X-Knopf") await page.click("#closeBtn");
      if (how === "Tippen daneben") await page.mouse.click(5, 5);
      if (how === "Escape-Taste") await page.keyboard.press("Escape");
      await expect(page.locator("#overlay")).not.toHaveClass(/show/);
      await expect(page.locator("#overlay")).toHaveAttribute("aria-hidden", "true");
      await expect(page.locator("#spinBtn")).toBeEnabled();
    });
  }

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
      ["Suppe", "Dritter Versuch?! Jetzt gilt's aber:"],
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
    expect(rec.x).toEqual(["Gulasch", "Lasagne", "Suppe", "Milchreis", "Bolognese"]);
    expect(await planText(page)).toBe("📅 Heute gibt's: 🍝 Bolognese");
  });
});

test.describe("Joker", () => {
  const cases = [
    ["Oma entscheidet", "👵"],
    ["Wunschessen", "🌟"],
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
      expect(res.mainHidden).toBe(true);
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
    await page.locator("#pickerGrid .pick", { hasText: "Leberknödel" }).click();
    expect(await planText(page)).toBe("📅 Heute gibt's: 🥟 Leberknödel");
  });
});

test.describe("Doppelt Nachtisch", () => {
  test("Joker → Hauptspeise direkt auf der Karte drehen", async ({ page, openAt }) => {
    await openAt(page, MONDAY);
    const j = await spinTo(page, "Doppelt Nachtisch");
    expect(j.verdict).toBe("🃏 JOKER! 🃏");
    expect(j.mainHidden, "Knopf „Hauptspeise drehen“").toBe(false);
    expect(j.waHidden, "noch kein WhatsApp ohne Hauptspeise").toBe(true);
    expect(j.againHidden).toBe(true);
    await expect(page.locator("#mainBtn")).toHaveText("🎡 Hauptspeise drehen");

    const main = await spinTo(page, "Schnitzel", { via: "mainBtn" });
    expect(main.verdict).toBe("Und als Hauptspeise gibt's:");
    expect(main.name).toBe("Schnitzel");
    expect(main.quip).toBe("Plattgeklopft, paniert, perfekt. Nachschlag ist Pflicht. Plus doppelt Nachtisch! 🍰🍰");
    expect(main.wa).toContain("🥩 *Schnitzel* 🥩\n+ doppelt Nachtisch 🍰🍰");
    expect(main.waHidden).toBe(false);
    expect(main.againHidden).toBe(false);
    expect(main.mainHidden).toBe(true);
    const rec = (await days(page))["2026-12-07"];
    expect(rec).toMatchObject({ n: "Schnitzel", d: 1, s: 1, x: ["Doppelt Nachtisch", "Schnitzel"] });
    await closeCard(page);
    expect(await planText(page)).toBe("📅 Heute gibt's: 🥩 Schnitzel + 🍰🍰");
    await expect(page.locator("#spinBtn")).toHaveText("🎄 Rad drehen!");
  });

  test("Karte zugemacht? Plan erinnert an die Hauptspeise, großer Knopf dreht sie", async ({ page, openAt }) => {
    await openAt(page, MONDAY);
    await spinTo(page, "Doppelt Nachtisch");
    await closeCard(page);
    expect(await planText(page)).toBe("📅 Heute gibt's: 🍰🍰 Doppelt Nachtisch – Hauptspeise noch drehen!");
    await expect(page.locator("#spinBtn")).toHaveText("🎡 Hauptspeise drehen");
    // auch nach Neuladen
    await openAt(page, MONDAY, { reload: true });
    await expect(page.locator("#spinBtn")).toHaveText("🎡 Hauptspeise drehen");
    const main = await spinTo(page, "Gulasch");
    expect(main.verdict).toBe("Und als Hauptspeise gibt's:");
    expect(main.wa).toContain("+ doppelt Nachtisch 🍰🍰");
    expect((await days(page))["2026-12-07"]).toMatchObject({ n: "Gulasch", d: 1, s: 1 });
  });

  test("Nachtisch bleibt gewonnen, auch beim Nachdrehen – und es kommt kein Joker mehr", async ({ page, openAt }) => {
    await openAt(page, MONDAY);
    await spinTo(page, "Doppelt Nachtisch");
    await spinTo(page, "Gulasch", { via: "mainBtn" });
    await page.evaluate(() => window.__seed(321));
    for (let i = 0; i < 6; i++) {
      const res = await spin(page, { via: "againBtn" });
      expect(JOKERS, `Nachdrehen ${i + 1}`).not.toContain(res.name);
      expect(res.quip).toContain("Plus doppelt Nachtisch! 🍰🍰");
      expect(res.wa).toContain("+ doppelt Nachtisch 🍰🍰");
    }
    const rec = (await days(page))["2026-12-07"];
    expect(rec.d).toBe(1);
    expect(rec.s, "Joker + Hauptspeise zählen als ein Versuch").toBe(7);
  });

  test("Hauptspeise von Hand gewählt → Nachtisch bleibt", async ({ page, openAt }) => {
    await openAt(page, MONDAY);
    await spinTo(page, "Doppelt Nachtisch");
    await closeCard(page);
    await page.click("#planEdit");
    await page.locator("#pickerGrid .pick", { hasText: "Dampfnudeln" }).click();
    expect(await planText(page)).toBe("📅 Heute gibt's: ☁️ Dampfnudeln + 🍰🍰");
    await expect(page.locator("#spinBtn")).toHaveText("🎄 Rad drehen!");
    expect((await days(page))["2026-12-07"]).toMatchObject({ n: "Dampfnudeln", d: 1 });
  });

  test("„Kein Oma-Essen“ nimmt auch den Nachtisch weg", async ({ page, openAt }) => {
    await openAt(page, MONDAY);
    await spinTo(page, "Doppelt Nachtisch");
    await closeCard(page);
    await page.click("#planEdit");
    await page.click("#pickerNone");
    expect(await planText(page)).toBe("📅 Heute gibt's: 🚫 Kein Oma-Essen");
    expect((await days(page))["2026-12-07"]).toMatchObject({ n: "", d: 0 });
    await expect(page.locator("#spinBtn")).toHaveText("🎄 Rad drehen!");
  });

  test("Nachtisch gilt nur für diesen einen Tag", async ({ page, openAt }) => {
    await openAt(page, MONDAY);
    await spinTo(page, "Doppelt Nachtisch");
    await spinTo(page, "Gulasch", { via: "mainBtn" });
    await openAt(page, D(2026, 12, 8, 9), { reload: true }); // Dienstag
    await expect(page.locator("#spinBtn")).toHaveText("🎄 Rad drehen!");
    const res = await spinTo(page, "Lasagne");
    expect(res.verdict).toBe("Das Christkind hat entschieden:");
    expect(res.quip).not.toContain("Nachtisch");
    expect(res.wa).not.toContain("Nachtisch");
    expect((await days(page))["2026-12-08"].d).toBe(0);
    // Joker sind am neuen Tag wieder möglich
    const counts = await page.evaluate(() => {
      window.__seed(8);
      let j = 0;
      for (let i = 0; i < 3000; i++) if (window.__omaRad.ITEMS[window.__omaRad.pickIndex(false)].joker) j++;
      return j;
    });
    expect(counts).toBeGreaterThan(100);
  });

  test("Am nächsten Tag zeigt der Verlauf den Vortag mit 🍰", async ({ page, openAt }) => {
    await openAt(page, MONDAY);
    await spinTo(page, "Doppelt Nachtisch");
    await spinTo(page, "Gulasch", { via: "mainBtn" });
    await openAt(page, D(2026, 12, 8, 9), { reload: true });
    const chip = await page.locator("#chips .chip").first().textContent();
    expect(chip).toBe("🍲 Gulasch + 🍰Mo., 7.12.");
  });
});
