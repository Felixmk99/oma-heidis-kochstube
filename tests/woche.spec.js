// Ganze Woche planen: Umschalter, Tage wählen, pro Tag drehen, Wochenplan-Karte, Joker
const { test, expect, D, spin, spinTo, days, setDays, planText } = require("./helpers");

const SAT = D(2026, 12, 12, 10);                 // Samstag → geplant wird Mo 14. bis Mi 16.12.
const MO = "2026-12-14", DI = "2026-12-15", MI = "2026-12-16";

const board = (page) => page.evaluate(() => ({
  hidden: document.getElementById("weekBoard").hidden,
  head: document.getElementById("weekHead").textContent,
  btn: document.getElementById("spinBtn").textContent,
  days: [...document.querySelectorAll("#weekDays .wday")].map((b) => ({
    day: b.dataset.day,
    name: b.querySelector(".wday-name").textContent,
    state: b.querySelector(".wday-state").textContent,
    on: b.getAttribute("aria-pressed") === "true",
  })),
}));
const weekCard = (page) => page.evaluate(() => ({
  shown: document.getElementById("weekDone").classList.contains("show"),
  title: document.getElementById("weekTitle").textContent,
  rows: [...document.querySelectorAll("#weekList .week-row")].map((li) => ({
    day: li.dataset.day,
    dish: li.querySelector(".week-row-dish").textContent,
    quip: (li.querySelector(".week-row-quip") || {}).textContent || "",
    fix: !!li.querySelector(".week-row-fix"),
  })),
  wa: decodeURIComponent(document.getElementById("weekWa").getAttribute("href").replace("https://wa.me/?text=", "")),
}));
const weekOn = (page) => page.locator("#modeWeek").click();
const tapDay = (page, k) => page.locator(`.wday[data-day="${k}"]`).click();
const confirm = (page) => page.locator("#okBtn").click();             // „✅ Eintragen …“
const pick = (page, name) => page.locator("#pickerGrid .pick", { hasText: new RegExp(` ${name}$`) }).click();

test("Umschalter: „Ganze Woche“ wird gemerkt, zeigt die richtigen Tage, zurück auf „Ein Tag“", async ({ page, openAt }) => {
  await openAt(page, SAT);
  let b = await board(page);
  expect(b.hidden, "Standard ist „Ein Tag“").toBe(true);
  expect(b.btn).toBe("🎄 Rad drehen!");

  await weekOn(page);
  b = await board(page);
  expect(b.hidden).toBe(false);
  expect(b.head).toBe("Nächste Woche bei Oma");
  expect(b.days.map((d) => [d.name, d.state, d.on])).toEqual([
    ["Mo 14.12.", "wird gedreht", true], ["Di 15.12.", "wird gedreht", true], ["Mi 16.12.", "wird gedreht", true],
  ]);
  expect(b.btn).toBe("🎄 Montag drehen!");

  // Montag nach 14 Uhr: nur noch Di und Mi – und der Modus ist nach dem Neuladen noch an
  await openAt(page, D(2026, 12, 14, 15), { reload: true });
  b = await board(page);
  expect(b.head).toBe("Diese Woche bei Oma");
  expect(b.days.map((d) => d.day)).toEqual([DI, MI]);
  expect(b.btn).toBe("🎄 Dienstag drehen!");

  await page.locator("#modeDay").click();
  expect(await board(page)).toMatchObject({ hidden: true, btn: "🎄 Rad drehen!" });
  await openAt(page, SAT, { reload: true });
  expect((await board(page)).hidden, "„Ein Tag“ wird auch gemerkt").toBe(true);
});

test("Ganze Woche: jeden Tag einzeln drehen, zweite Chance, dann steht der Wochenplan", async ({ page, openAt, db }) => {
  await openAt(page, SAT);
  await weekOn(page);

  // Montag drehen …
  let r = await spinTo(page, "Lasagne");
  expect(r.forDay).toBe("📅 Für Montag, 14.12.");
  expect(r.okText).toBe("✅ Eintragen, weiter mit Dienstag");
  expect(r.waHidden, "geteilt wird am Ende der ganze Plan").toBe(true);
  // … zweite Chance – gilt wieder für Montag
  r = await spinTo(page, "Gulasch", { via: "againBtn", day: MO });
  expect(r.verdict).toBe("Na gut, zweiter Versuch …");
  expect(r.forDay).toBe("📅 Für Montag, 14.12.");
  await confirm(page);
  let b = await board(page);
  expect(b.days[0]).toMatchObject({ state: "Gulasch", on: false });
  expect(b.btn).toBe("🎄 Dienstag drehen!");
  expect((await weekCard(page)).shown, "erst wenn alle Tage gedreht sind").toBe(false);

  // Dienstag und Mittwoch (echter Zufall mit festem Startwert)
  await page.evaluate(() => window.__seed(5));
  r = await spin(page);
  expect(r.forDay).toBe("📅 Für Dienstag, 15.12.");
  expect(r.okText).toBe("✅ Eintragen, weiter mit Mittwoch");
  await confirm(page);
  r = await spin(page);
  expect(r.forDay).toBe("📅 Für Mittwoch, 16.12.");
  expect(r.okText).toBe("✅ Eintragen – fertig!");
  await confirm(page);

  // Der Wochenplan steht!
  const d = await days(page);
  const names = [MO, DI, MI].map((k) => d[k].n);
  expect(names[0]).toBe("Gulasch");
  expect(new Set(names).size, "kein Gericht doppelt").toBe(3);
  const w = await weekCard(page);
  expect(w.shown).toBe(true);
  expect(w.title).toBe("Nächste Woche bei Oma");
  expect(w.rows.map((x) => x.day)).toEqual([MO, DI, MI]);
  w.rows.forEach((row, i) => expect(row.dish).toContain(names[i]));
  expect(w.wa).toContain("der Wochenplan steht!");
  expect(w.wa).toContain("📅 Mo 14.12.: 🍲 *Gulasch*");
  for (const n of names) expect(w.wa).toContain(`*${n}*`);
  expect(w.wa).toContain("127.0.0.1:4173/");

  // Alle drei Tage sind in der gemeinsamen Datenbank
  await expect.poll(() => [MO, DI, MI].map((k) => db.days[k] && db.days[k].n)).toEqual(names);

  // Oben steht die ganze Woche; geplante Tage lassen sich dort ändern
  await page.locator("#weekOk").click();
  expect(await planText(page)).toBe("📅 Montag gibt's: 🍲 Gulasch");
  await expect(page.locator("#planMore .plan-more-day")).toHaveText(["Dienstag", "Mittwoch"]);
  await page.locator(`#planMore .plan-more-row[data-day="${MI}"]`).click();
  await expect(page.locator("#pickerTitle")).toHaveText("Was gibt's am Mittwoch?");
  await page.keyboard.press("Escape");

  // Nichts mehr zu drehen → der Knopf zeigt den Wochenplan wieder (ohne neu zu drehen)
  b = await board(page);
  expect(b.btn).toBe("📋 Wochenplan ansehen");
  await page.locator("#spinBtn").click();
  expect((await weekCard(page)).shown).toBe(true);
  expect(Object.values(await days(page)).map((x) => x.s), "nichts neu gedreht").toEqual([2, 1, 1]);
});

test("Tage weglassen, geplante Tage bleiben, einzelner Tag neu drehen", async ({ page, openAt }) => {
  await openAt(page, SAT);
  await setDays(page, { [DI]: { n: "Lasagne", t: 5, s: 1, x: ["Lasagne"] } });
  await weekOn(page);
  let b = await board(page);
  expect(b.days.map((d) => [d.state, d.on])).toEqual([["wird gedreht", true], ["Lasagne", false], ["wird gedreht", true]]);

  await tapDay(page, MI);                                  // Mittwoch weglassen
  b = await board(page);
  expect(b.days[2]).toMatchObject({ state: "frei", on: false });
  expect(b.btn).toBe("🎄 Montag drehen!");

  const r = await spinTo(page, "Käsespätzle");               // Dienstag hat schon Fleisch → Montag fleischlos
  expect(r.meatNote).toBe("🥦 Fleischpause – am Dienstag gibt's schon Lasagne!");
  expect(r.okText, "Dienstag ist schon geplant, Mittwoch weggelassen").toBe("✅ Eintragen – fertig!");
  await confirm(page);
  let w = await weekCard(page);
  expect(w.rows.map((x) => [x.day, x.dish])).toEqual([[MO, "🫕 Käsespätzle"], [DI, "🥧 Lasagne"]]);
  expect((await days(page))[DI], "Dienstag blieb unverändert").toEqual({ n: "Lasagne", t: 5, s: 1, x: ["Lasagne"] });
  await page.locator("#weekOk").click();

  // Dienstag antippen = neu drehen
  await tapDay(page, DI);
  b = await board(page);
  expect(b.days[1]).toMatchObject({ state: "neu drehen", on: true });
  expect(b.btn).toBe("🎄 Dienstag neu drehen!");
  const r2 = await spinTo(page, "Gulasch");
  expect(r2.forDay).toBe("📅 Für Dienstag, 15.12.");
  expect(r2.verdict).toBe("Na gut, zweiter Versuch …");
  await confirm(page);
  w = await weekCard(page);
  expect(w.shown).toBe(true);
  expect(w.rows.map((x) => x.dish)).toEqual(["🫕 Käsespätzle", "🍲 Gulasch"]);
  expect((await days(page))[MI], "Mittwoch wurde nicht gedreht").toBeUndefined();
});

test("Joker in der Wochenplanung: Gericht gleich oder später eintragen", async ({ page, openAt }) => {
  await openAt(page, SAT);
  await weekOn(page);
  await tapDay(page, MI);

  // Montag: Joker → gleich eintragen
  let r = await spinTo(page, "Oma entscheidet");
  expect(r.verdict).toBe("🃏 JOKER! 🃏");
  expect(r.fixHidden).toBe(false);
  await page.locator("#fixBtn").click();
  await expect(page.locator("#pickerTitle")).toHaveText("Was gibt's am Montag?");
  await pick(page, "Lasagne");
  const b = await board(page);
  expect(b.days[0].state).toBe("Lasagne");
  expect(b.btn).toBe("🎄 Dienstag drehen!");

  // Dienstag: Joker erst mal offen lassen → in der Wochenplan-Karte nachtragen
  r = await spinTo(page, "Opa wünscht sich was");
  expect(r.fixHidden).toBe(false);
  await confirm(page);
  let w = await weekCard(page);
  expect(w.rows[1]).toMatchObject({ day: DI, dish: "👴 Opa wünscht sich was", fix: true });
  expect(w.rows[1].quip).toContain("Noch offen");
  expect(w.wa).toContain("📅 Mo 14.12.: 🥧 *Lasagne*");
  expect(w.wa).toContain("📅 Di 15.12.: 👴 *Opa wünscht sich was* (Joker 🃏 – noch offen)");
  await page.locator(".week-row-fix").click();
  await expect(page.locator("#pickerTitle")).toHaveText("Was gibt's am Dienstag?");
  await pick(page, "Gulasch");
  w = await weekCard(page);
  expect(w.shown).toBe(true);
  expect(w.rows.map((x) => [x.dish, x.fix])).toEqual([["🥧 Lasagne", false], ["🍲 Gulasch", false]]);
});
