// Regeln: Essenstage, Sperre, fairer Zufall, Joker-Chancen – inklusive Langzeit-Simulation
const { test, expect, D, setDays } = require("./helpers");

const rec = (n, extra = {}) => ({ n, t: 1, s: 1, x: [n], ...extra });

// N-mal auslosen (ohne zu speichern) und zählen – optional für einen bestimmten Essenstag
async function countPicks(page, times, { seed = 1, day } = {}) {
  return page.evaluate(([times, seed, day]) => {
    window.__seed(seed);
    const { ITEMS, pickIndex } = window.__omaRad;
    const c = {};
    for (let i = 0; i < times; i++) { const n = ITEMS[pickIndex(undefined, day || undefined)].name; c[n] = (c[n] || 0) + 1; }
    return c;
  }, [times, seed, day || null]);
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
  test("Tabelle: Wann zählt eine Drehung für welchen Essenstag?", async ({ page, openAt }) => {
    await openAt(page, D(2026, 12, 7, 10));
    for (const [label, time, want] of cases) {
      const got = await page.evaluate((t) => window.__omaRad.lunchKeyOf(t), time.getTime());
      expect.soft(got, label).toBe(want);
    }
  });

  test("Tabelle: Welche Tage plant „Ganze Woche“?", async ({ page, openAt }) => {
    await openAt(page, D(2026, 12, 7, 10));
    const week = (...d) => d.map((x) => `2026-12-${x}`);
    const cases = [
      ["Samstag → Mo, Di, Mi", D(2026, 12, 12, 10), week(14, 15, 16)],
      ["Montag 13:59 → Mo, Di, Mi", D(2026, 12, 14, 13, 59), week(14, 15, 16)],
      ["Montag 14:00 → nur noch Di, Mi", D(2026, 12, 14, 14, 0), week(15, 16)],
      ["Mittwoch 10:00 → nur noch Mi", D(2026, 12, 16, 10), week(16)],
      ["Mittwoch 14:00 → nächste Woche", D(2026, 12, 16, 14, 0), week(21, 22, 23)],
      ["Silvester → erste Woche im neuen Jahr", D(2026, 12, 31, 12), ["2027-01-04", "2027-01-05", "2027-01-06"]],
    ];
    for (const [label, time, want] of cases) {
      const got = await page.evaluate((t) => window.__omaRad.weekDaysOf(t), time.getTime());
      expect.soft(got, label).toEqual(want);
    }
  });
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
    await setDays(page, { "2026-12-07": { n: "Kartoffelsuppe", t: 1, s: 3, x: ["Schnitzel", "Lasagne", "Kartoffelsuppe"] } });
    const c = await countPicks(page, 3000);
    for (const n of ["Schnitzel", "Lasagne", "Kartoffelsuppe"]) expect(c[n] || 0, n).toBe(0);
  });

  test("Wochenplanung: in einer Woche nichts doppelt – auch beim Neu-Drehen einzelner Tage", async ({ page, openAt }) => {
    await openAt(page, D(2027, 1, 2, 10));
    const res = await page.evaluate(() => {
      window.__seed(77);
      const { ITEMS, pickIndex, weekDaysOf, lunchKeyOf, saveDays } = window.__omaRad;
      const days = {};
      const problems = [];
      // für Tag k drehen (wie die Seite: Ergebnis wird sofort gespeichert)
      const put = (k, idx) => {
        const r = days[k] || { n: "", t: 0, s: 0, x: [] };
        const name = ITEMS[idx].name;
        if (r.x.includes(name)) problems.push(`${k}: ${name} doppelt am selben Tag`);
        r.x.push(name); r.s++; r.n = name;
        days[k] = r;
        saveDays(days);
      };
      const seq = [];
      for (let w = 0; w < 120; w++) {
        const sat = new Date(2027, 0, 2 + 7 * w, 10).getTime();
        const week = weekDaysOf(sat);                                  // am Samstag: Mo, Di, Mi
        week.forEach((k) => put(k, pickIndex(sat, k)));
        const again = week[Math.floor(Math.random() * 3)];             // einen Tag neu drehen
        put(again, pickIndex(sat, again));
        const mon = new Date(2027, 0, 4 + 7 * w, 10).getTime();        // Montag: „Ein Tag“ nachdrehen
        put(lunchKeyOf(mon), pickIndex(mon));
        week.forEach((k) => seq.push(days[k].n));
      }
      const meat = (n) => ITEMS.find((x) => x.name === n).fleisch;
      let repeats = 0, meatTwice = 0;
      for (let i = 1; i < seq.length; i++) {
        if (seq[i] === seq[i - 1] || seq[i] === seq[i - 2]) repeats++;
        if (i % 3 && meat(seq[i]) && meat(seq[i - 1])) meatTwice++;      // Mo→Di, Di→Mi
      }
      return { problems, repeats, meatTwice, count: seq.length };
    });
    expect(res.problems).toEqual([]);
    expect(res.count).toBe(360);
    expect(res.repeats, "gleiches Gericht in einer Woche oder an aufeinanderfolgenden Essenstagen").toBe(0);
    expect(res.meatTwice, "Fleisch an zwei Essenstagen hintereinander").toBe(0);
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
    await setDays(page, { "2026-12-07": { n: "Kartoffelsuppe", t: 1, s: 99, x: all } });
    const c = await countPicks(page, 2000);
    expect(c["Kartoffelsuppe"] || 0).toBe(0);
    const jokers = ["Oma entscheidet", "Opa wünscht sich was"];
    for (const j of jokers) expect(c[j] || 0).toBe(0);
    expect(Object.values(c).reduce((a, b) => a + b, 0)).toBe(2000);
  });

  test("Kein Fleisch an zwei Essenstagen hintereinander (Mo→Di, Di→Mi)", async ({ page, openAt }) => {
    await openAt(page, D(2026, 12, 13, 19)); // Sonntagabend
    const meat = await page.evaluate(() => window.__omaRad.ITEMS.filter((x) => x.fleisch).map((x) => x.name));
    const cases = [
      // [Fall, gespeicherte Tage, gedreht für, Fleisch erlaubt?]
      ["Di nach Gulasch am Mo", { "2026-12-14": rec("Gulasch") }, "2026-12-15", false],
      ["Mi nach Gulasch am Di", { "2026-12-15": rec("Gulasch") }, "2026-12-16", false],
      ["Mi nach fleischlosem Di", { "2026-12-14": rec("Gulasch"), "2026-12-15": rec("Milchreis") }, "2026-12-16", true],
      ["Mi nach freiem Di (Kein Oma-Essen)", { "2026-12-14": rec("Gulasch"), "2026-12-15": rec("") }, "2026-12-16", true],
      ["Mo nach Fleisch am Mi davor (Wochenende dazwischen)", { "2026-12-09": rec("Gulasch") }, "2026-12-14", true],
      ["Mo neu drehen, Di ist schon Schnitzel", { "2026-12-15": rec("Schnitzel") }, "2026-12-14", false],
      ["Di nach Joker am Mo", { "2026-12-14": rec("Oma entscheidet") }, "2026-12-15", true],
    ];
    for (const [label, data, day, allowed] of cases) {
      await setDays(page, data);
      const c = await countPicks(page, 2000, { day });
      const meatPicks = meat.reduce((s, n) => s + (c[n] || 0), 0);
      if (allowed) expect.soft(meatPicks, label).toBeGreaterThan(0);
      else expect.soft(meatPicks, label).toBe(0);
    }

    // Lockerung: alle fleischlosen Gerichte für Dienstag schon gedreht → trotzdem ein Ergebnis
    const meatless = await page.evaluate(() => window.__omaRad.ITEMS.filter((x) => !x.joker && !x.fleisch).map((x) => x.name));
    await setDays(page, { "2026-12-14": rec("Gulasch"), "2026-12-15": { n: "Milchreis", t: 1, s: 13, x: meatless } });
    const c = await countPicks(page, 1000, { day: "2026-12-15" });
    for (const n of [...meatless, "Gulasch"]) expect(c[n] || 0, n).toBe(0);
    expect(meat.reduce((s, n) => s + (c[n] || 0), 0)).toBeGreaterThan(900);
  });
});

test.describe("Fairer Zufall und Joker-Chancen", () => {
  test("Lange nicht gegessen schlägt gerade erst gegessen deutlich", async ({ page, openAt }) => {
    await openAt(page, D(2026, 12, 14, 9)); // Montag
    // Schnitzel: letzter Mittwoch (5 Tage her) – erlaubt, aber frisch. Gulasch: 8 Wochen her.
    const h = { "2026-10-19": rec("Gulasch"), "2026-12-09": rec("Schnitzel"), "2026-12-08": rec("Kartoffelsuppe"), "2026-12-07": rec("Lasagne") };
    await setDays(page, h);
    const c = await countPicks(page, 20000, { seed: 7 });
    expect(c["Kartoffelsuppe"] || 0).toBe(0); // vorletzter Essenstag
    expect(c["Schnitzel"] || 0).toBe(0); // letzter Essenstag
    // Lasagne (7 Tage her, Gewicht 4) gegen Gulasch (56 Tage her, Gewicht 81)
    expect((c["Gulasch"] || 0) / Math.max(1, c["Lasagne"] || 0)).toBeGreaterThan(8);
  });

  test("Jeder Joker hat ca. 3 % Chance (zusammen ca. 6 %)", async ({ page, openAt }) => {
    await openAt(page, D(2026, 12, 7, 10));
    const N = 40000;
    const c = await countPicks(page, N, { seed: 3 });
    for (const j of ["Oma entscheidet", "Opa wünscht sich was"]) {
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
      let meatTwice = 0;
      let t = new Date(2027, 0, 4, 11).getTime();
      for (let i = 0; i < 600; i++) {
        const k = lunchKeyOf(t);
        if (![1, 2, 3].includes(new Date(k + "T12:00:00").getDay())) problems.push("kein Essenstag: " + k);
        const spins = Math.random() < 0.25 ? 2 : 1;
        for (let s = 0; s < spins; s++) {
          saveDays(days);
          const r = days[k] || { n: "", t: 0, s: 0, x: [] };
          const it = ITEMS[pickIndex(t)];
          if (r.x.includes(it.name)) problems.push(`${k}: ${it.name} doppelt am selben Tag`);
          r.x.push(it.name); r.s++; r.n = it.name;
          days[k] = r;
        }
        seq.push(days[k].n);
        if (new Date(k + "T12:00:00").getDay() !== 1 && byName[days[k].n].fleisch && byName[seq[seq.length - 2]].fleisch) meatTwice++;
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
      return { repeats, meatTwice, problems, dishKinds: Object.keys(count).length, min: Math.min(...Object.values(count)), max: Math.max(...Object.values(count)), gapMax, jokerShare: (seq.length - dishes.length) / seq.length };
    });
    expect(res.problems).toEqual([]);
    expect(res.repeats, "gleiche Gerichte an aufeinanderfolgenden Essenstagen").toBe(0);
    expect(res.meatTwice, "Fleisch an zwei Essenstagen hintereinander").toBe(0);
    expect(res.dishKinds).toBe(21);
    expect(res.min, "seltenstes Gericht").toBeGreaterThanOrEqual(14);
    expect(res.max, "häufigstes Gericht").toBeLessThanOrEqual(34);
    expect(res.gapMax, "längste Pause eines Gerichts (Essenstage)").toBeLessThanOrEqual(90);
    expect(res.jokerShare).toBeGreaterThan(0.03);
    expect(res.jokerShare).toBeLessThan(0.15);
  });
});
