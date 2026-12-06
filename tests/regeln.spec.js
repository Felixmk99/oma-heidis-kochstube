// Regeln: Essenstage, Sperre, fairer Zufall, Joker-Chancen – inklusive Langzeit-Simulation
const { test, expect, D, setDays } = require("./helpers");

const rec = (n, extra = {}) => ({ n, t: 1, s: 1, d: 0, x: [n], ...extra });

// N-mal auslosen (ohne zu speichern) und zählen
async function countPicks(page, times, { mainOnly = false, seed = 1 } = {}) {
  return page.evaluate(([times, mainOnly, seed]) => {
    window.__seed(seed);
    const { ITEMS, pickIndex } = window.__omaRad;
    const c = {};
    for (let i = 0; i < times; i++) { const n = ITEMS[pickIndex(mainOnly)].name; c[n] = (c[n] || 0) + 1; }
    return c;
  }, [times, mainOnly, seed]);
}

test.describe("Essenstage (Mo/Di/Mi, Grenze 14 Uhr)", () => {
  const cases = [
    ["Sonntagabend → Montag", D(2026, 12, 6, 19), "2026-12-07"],
    ["Montag 0:00 → Montag", D(2026, 12, 7, 0, 0), "2026-12-07"],
    ["Montag 13:59:59 → Montag", D(2026, 12, 7, 13, 59, 59), "2026-12-07"],
    ["Montag 14:00 → Dienstag", D(2026, 12, 7, 14, 0, 0), "2026-12-08"],
    ["Dienstag 20:00 → Mittwoch", D(2026, 12, 8, 20), "2026-12-09"],
    ["Mittwoch 9:00 → Mittwoch", D(2026, 12, 9, 9), "2026-12-09"],
    ["Mittwoch 15:00 → nächster Montag", D(2026, 12, 9, 15), "2026-12-14"],
    ["Donnerstag → Montag", D(2026, 12, 10, 12), "2026-12-14"],
    ["Samstag → Montag", D(2026, 12, 12, 23, 59), "2026-12-14"],
    ["Jahreswechsel", D(2026, 12, 30, 18), "2027-01-04"],
    ["Silvester → Montag im neuen Jahr", D(2026, 12, 31, 12), "2027-01-04"],
    ["Zeitumstellung Frühling (So 28.3.2027)", D(2027, 3, 28, 19), "2027-03-29"],
    ["Zeitumstellung Herbst (So 25.10.2026)", D(2026, 10, 25, 19), "2026-10-26"],
    ["Schaltjahr 29.2.2028 (Di) 15:00 → Mi 1.3.", D(2028, 2, 29, 15), "2028-03-01"],
  ];
  for (const [label, time, want] of cases) {
    test(label, async ({ page, openAt }) => {
      await openAt(page, D(2026, 12, 7, 10));
      const got = await page.evaluate((t) => window.__omaRad.lunchKeyOf(t), time.getTime());
      expect(got).toBe(want);
    });
  }
});

test.describe("Keine Wiederholung", () => {
  test("Gerichte der letzten 2 Essenstage kommen nicht dran", async ({ page, openAt }) => {
    await openAt(page, D(2026, 12, 9, 9)); // Mittwoch → für Mittwoch
    await setDays(page, { "2026-12-02": rec("Lasagne"), "2026-12-07": rec("Gulasch"), "2026-12-08": rec("Milchreis") });
    const c = await countPicks(page, 3000);
    expect(c["Gulasch"] || 0, "Montag").toBe(0);
    expect(c["Milchreis"] || 0, "Dienstag").toBe(0);
    expect(c["Lasagne"] || 0, "letzter Mittwoch ist 3 Essenstage her und darf wieder").toBeGreaterThan(0);
  });

  test("Was für diesen Tag schon gedreht wurde, kommt beim Nachdrehen nicht", async ({ page, openAt }) => {
    await openAt(page, D(2026, 12, 7, 10));
    await setDays(page, { "2026-12-07": { n: "Suppe", t: 1, s: 3, d: 0, x: ["Schnitzel", "Lasagne", "Suppe"] } });
    const c = await countPicks(page, 3000);
    for (const n of ["Schnitzel", "Lasagne", "Suppe"]) expect(c[n] || 0, n).toBe(0);
  });

  test("Tage mit „Kein Oma-Essen“ zählen nicht als Essenstag", async ({ page, openAt }) => {
    await openAt(page, D(2026, 12, 9, 9));
    await setDays(page, { "2026-12-02": rec("Lasagne"), "2026-12-07": rec("Gulasch"), "2026-12-08": rec("", { x: ["Milchreis"] }) });
    const c = await countPicks(page, 3000);
    expect(c["Gulasch"] || 0).toBe(0);
    expect(c["Lasagne"] || 0, "rückt als vorletzter Essenstag nach").toBe(0);
    expect(c["Milchreis"] || 0, "nur gedreht, nicht gegessen").toBeGreaterThan(0);
  });

  test("Einträge an anderen Wochentagen (alte Testdaten) werden ignoriert", async ({ page, openAt }) => {
    await openAt(page, D(2026, 12, 9, 9));
    await setDays(page, { "2026-12-06": rec("Gulasch"), "2026-12-05": rec("Milchreis") }); // So, Sa
    const c = await countPicks(page, 3000);
    expect(c["Gulasch"] || 0).toBeGreaterThan(0);
    expect(c["Milchreis"] || 0).toBeGreaterThan(0);
  });

  test("Ein Joker vom letzten Essenstag kommt nicht gleich wieder", async ({ page, openAt }) => {
    await openAt(page, D(2026, 12, 8, 9));
    await setDays(page, { "2026-12-07": rec("Oma entscheidet") });
    const c = await countPicks(page, 6000);
    expect(c["Oma entscheidet"] || 0).toBe(0);
    expect(c["Opa wünscht sich was"] || 0).toBeGreaterThan(0);
  });

  test("Notfall: alles schon gedreht → trotzdem ein Ergebnis, nur nicht das letzte", async ({ page, openAt }) => {
    await openAt(page, D(2026, 12, 7, 10));
    const all = await page.evaluate(() => window.__omaRad.ITEMS.map((x) => x.name));
    await setDays(page, { "2026-12-07": { n: "Suppe", t: 1, s: 99, d: 0, x: all } });
    const c = await countPicks(page, 2000);
    expect(c["Suppe"] || 0).toBe(0);
    const jokers = ["Oma entscheidet", "Wunschessen", "Opa wünscht sich was", "Doppelt Nachtisch"];
    for (const j of jokers) expect(c[j] || 0).toBe(0);
    expect(Object.values(c).reduce((a, b) => a + b, 0)).toBe(2000);
  });

  test("Nach „Doppelt Nachtisch“ (nur Hauptspeise) kommen nie Joker", async ({ page, openAt }) => {
    await openAt(page, D(2026, 12, 7, 10));
    const c = await countPicks(page, 5000, { mainOnly: true });
    for (const j of ["Oma entscheidet", "Wunschessen", "Opa wünscht sich was", "Doppelt Nachtisch"]) expect(c[j] || 0, j).toBe(0);
  });
});

test.describe("Fairer Zufall und Joker-Chancen", () => {
  test("Lange nicht gegessen schlägt gerade erst gegessen deutlich", async ({ page, openAt }) => {
    await openAt(page, D(2026, 12, 14, 9)); // Montag
    // Schnitzel: letzter Mittwoch (5 Tage her) – erlaubt, aber frisch. Gulasch: 8 Wochen her.
    const h = { "2026-10-19": rec("Gulasch"), "2026-12-09": rec("Schnitzel"), "2026-12-08": rec("Suppe"), "2026-12-07": rec("Lasagne") };
    await setDays(page, h);
    const c = await countPicks(page, 20000, { seed: 7 });
    expect(c["Suppe"] || 0).toBe(0); // vorletzter Essenstag
    expect(c["Schnitzel"] || 0).toBe(0); // letzter Essenstag
    // Lasagne (7 Tage her, Gewicht 4) gegen Gulasch (56 Tage her, Gewicht 81)
    expect((c["Gulasch"] || 0) / Math.max(1, c["Lasagne"] || 0)).toBeGreaterThan(8);
  });

  test("Jeder Joker hat ca. 3 % Chance (zusammen ca. 12 %)", async ({ page, openAt }) => {
    await openAt(page, D(2026, 12, 7, 10));
    const N = 40000;
    const c = await countPicks(page, N, { seed: 3 });
    for (const j of ["Oma entscheidet", "Wunschessen", "Opa wünscht sich was", "Doppelt Nachtisch"]) {
      const share = (c[j] || 0) / N;
      expect(share, j).toBeGreaterThan(0.024);
      expect(share, j).toBeLessThan(0.036);
    }
  });

  test("Langzeit: 600 Essenstage mit Nachdrehen – Regeln halten, alles kommt dran", async ({ page, openAt }) => {
    await openAt(page, D(2027, 1, 4, 9));
    const res = await page.evaluate(() => {
      window.__seed(2024);
      const { ITEMS, pickIndex, lunchKeyOf, saveDays } = window.__omaRad;
      const byName = Object.fromEntries(ITEMS.map((x) => [x.name, x]));
      const days = {};
      const seq = [];
      const problems = [];
      let t = new Date(2027, 0, 4, 11).getTime();
      for (let i = 0; i < 600; i++) {
        const k = lunchKeyOf(t);
        if (![1, 2, 3].includes(new Date(k + "T12:00:00").getDay())) problems.push("kein Essenstag: " + k);
        const spins = Math.random() < 0.25 ? 2 : 1;
        for (let s = 0; s < spins; s++) {
          saveDays(days);
          const r = days[k] || { n: "", t: 0, s: 0, d: 0, x: [] };
          const dessert = !!r.d;
          let it = ITEMS[pickIndex(dessert, t)];
          if (r.x.includes(it.name)) problems.push(`${k}: ${it.name} doppelt am selben Tag`);
          if (dessert && it.joker) problems.push(`${k}: Joker nach Nachtisch`);
          r.x.push(it.name); r.s++; r.n = it.name; r.d = dessert || it.joker === "dessert" ? 1 : 0;
          days[k] = r;
          if (it.joker === "dessert") {
            saveDays(days);
            const main = ITEMS[pickIndex(true, t)];
            if (main.joker) problems.push(`${k}: Joker als Hauptspeise`);
            r.x.push(main.name); r.n = main.name;
          }
        }
        seq.push(days[k].n);
        // nächster Essenstag, mal am Vorabend, mal am Vormittag gedreht
        const kd = new Date(k + "T11:00:00");
        const next = new Date(kd);
        next.setDate(next.getDate() + (kd.getDay() === 3 ? 5 : 1));
        if (Math.random() < 0.5) { next.setDate(next.getDate() - 1); next.setHours(19); }
        t = next.getTime();
      }
      let repeats = 0;
      for (let i = 2; i < seq.length; i++) if (seq[i] === seq[i - 1] || seq[i] === seq[i - 2]) repeats++;
      const dishes = seq.filter((n) => !byName[n].joker);
      const count = {};
      dishes.forEach((n) => (count[n] = (count[n] || 0) + 1));
      const last = {};
      let gapMax = 0;
      seq.forEach((n, i) => { if (!byName[n].joker && last[n] !== undefined) gapMax = Math.max(gapMax, i - last[n]); last[n] = i; });
      return { repeats, problems, dishKinds: Object.keys(count).length, min: Math.min(...Object.values(count)), max: Math.max(...Object.values(count)), gapMax, jokerShare: (seq.length - dishes.length) / seq.length };
    });
    expect(res.problems).toEqual([]);
    expect(res.repeats, "gleiche Gerichte an aufeinanderfolgenden Essenstagen").toBe(0);
    expect(res.dishKinds).toBe(24);
    expect(res.min, "seltenstes Gericht").toBeGreaterThanOrEqual(14);
    expect(res.max, "häufigstes Gericht").toBeLessThanOrEqual(34);
    expect(res.gapMax, "längste Pause eines Gerichts (Essenstage)").toBeLessThanOrEqual(90);
    expect(res.jokerShare).toBeGreaterThan(0.03);
    expect(res.jokerShare).toBeLessThan(0.15);
  });
});
