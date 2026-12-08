// Das Rad: Anzeige, Drehung, Löffel, Spannung, Ton – auf iPhone, kleinem iPhone und Computer
const { test, expect, D, spin, spinTo, randomFor, waitForResult, pointerItem, days, closeCard } = require("./helpers");

const MONDAY = D(2026, 12, 7, 10);
const SCREEN = { tag: "@bildschirm" }; // läuft zusätzlich auf kleinem iPhone und Computer

// Hier wird die echte, volle Dreh-Animation geprüft (sonst ist in den Tests die kurze Drehung an)
test.use({ reducedMotion: "no-preference" });

const overflow = (page) => page.evaluate(() => ({
  doc: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  body: document.body.scrollWidth - document.documentElement.clientWidth,
  scrollX: window.scrollX,
}));
const rotation = (page) => page.evaluate(() => {
  const m = (document.getElementById("disk").style.transform || "").match(/rotate\(([-\d.e]+)deg\)/);
  return m ? Number(m[1]) : 0;
});

test.describe("Aussehen", () => {
  test("Rad, Löffel und Knopf passen auf den Bildschirm", SCREEN, async ({ page, openAt }) => {
    await openAt(page, MONDAY);
    const vw = await page.evaluate(() => document.documentElement.clientWidth);
    for (const id of ["wheelArea", "spoon", "spinBtn", "hub"]) {
      const box = await page.locator("#" + id).boundingBox();
      expect(box, id).not.toBeNull();
      expect(box.x, `${id} links`).toBeGreaterThanOrEqual(-1);
      expect(box.x + box.width, `${id} rechts`).toBeLessThanOrEqual(vw + 1);
    }
    const wheel = await page.locator("#wheelArea").boundingBox();
    expect(wheel.width, "Rad nicht winzig").toBeGreaterThan(Math.min(260, vw * 0.7));
    await expect(page.locator("#spinBtn")).toBeVisible();
    await expect(page.locator("#spinBtn")).toHaveText("🎄 Rad drehen!");
    expect(await overflow(page)).toEqual({ doc: 0, body: 0, scrollX: 0 });
  });

  test("Wochenplanung passt auf den Bildschirm – auch der längste Knopf", SCREEN, async ({ page, openAt }) => {
    await openAt(page, D(2026, 12, 12, 10));
    const planned = (n) => ({ n, t: 1, s: 1, x: [n] });
    await page.evaluate((d) => window.__omaRad.saveDays(d),
      { "2026-12-14": planned("Paprika-Sahne-Schnitzel"), "2026-12-15": planned("Knödel mit Pilzen"), "2026-12-16": planned("Opa wünscht sich was") });
    await page.locator("#modeWeek").click();
    await page.locator('.wday[data-day="2026-12-16"]').click();
    await expect(page.locator("#spinBtn")).toHaveText("🎄 Mittwoch neu drehen!");
    const vw = await page.evaluate(() => document.documentElement.clientWidth);
    const btn = await page.locator("#spinBtn").boundingBox();
    expect(btn.height, "Knopftext in einer Zeile").toBeLessThan(70);
    for (const sel of ["#modeSwitch", "#weekDays .wday >> nth=0", "#weekDays .wday >> nth=2"]) {
      const box = await page.locator(sel).boundingBox();
      expect(box.x, `${sel} links`).toBeGreaterThanOrEqual(-1);
      expect(box.x + box.width, `${sel} rechts`).toBeLessThanOrEqual(vw + 1);
    }
    expect(await overflow(page)).toEqual({ doc: 0, body: 0, scrollX: 0 });
  });

  test("Lichterkette und Schnee füllen die Breite", SCREEN, async ({ page, openAt }) => {
    await openAt(page, MONDAY);
    const r = await page.evaluate(() => ({
      bulbs: document.querySelectorAll("#lights .bulb").length,
      snowW: document.getElementById("snow").getBoundingClientRect().width,
      vw: document.documentElement.clientWidth,
    }));
    expect(r.bulbs).toBeGreaterThan(5);
    expect(Math.abs(r.snowW - r.vw)).toBeLessThanOrEqual(20);
  });
});

test.describe("Drehen", () => {
  test("Seite wird beim Drehen nicht breiter (vorher, währenddessen, danach)", SCREEN, async ({ page, openAt }) => {
    await openAt(page, MONDAY);
    await page.evaluate(() => window.__seed(11));
    expect(await overflow(page)).toEqual({ doc: 0, body: 0, scrollX: 0 });
    await page.click("#spinBtn");
    for (let i = 0; i < 30; i++) {
      await page.clock.runFor(250);
      expect(await overflow(page), `nach ${(i + 1) * 250} ms`).toEqual({ doc: 0, body: 0, scrollX: 0 });
    }
    await waitForResult(page);
    expect(await overflow(page)).toEqual({ doc: 0, body: 0, scrollX: 0 });
    await closeCard(page);
    expect(await overflow(page)).toEqual({ doc: 0, body: 0, scrollX: 0 });
  });

  test("Der Löffel zeigt immer genau auf das Ergebnis", SCREEN, async ({ page, openAt }, testInfo) => {
    await openAt(page, MONDAY);
    await page.evaluate(() => window.__seed(4711));
    const rounds = testInfo.project.name === "iphone-chromium" ? 6 : 3;
    for (let i = 0; i < rounds; i++) {
      const res = await spin(page, { via: i % 2 ? "againBtn" : "spinBtn" });
      const p = await pointerItem(page);
      expect(p.name, `Runde ${i + 1}`).toBe(res.name);
    }
  });

  test("Spannung: Rad bleibt erst ein Feld davor stehen, wackelt – und rutscht dann aufs Ziel", async ({ page, openAt }) => {
    await openAt(page, MONDAY);
    const r = await randomFor(page, "Lasagne");
    // Reihenfolge der Zufallszahlen in spin(): Auswahl, Spannung ja/nein, Position im Feld, Abstand, Runden, Dauer
    await page.evaluate((q) => window.__queue(q), [r, 0.1, 0.5, 0.5, 0, 0]);
    const idx = await page.evaluate(() => window.__omaRad.ITEMS.findIndex((x) => x.name === "Lasagne"));
    const before = await page.evaluate((i) => window.__omaRad.ITEMS[(i + 1) % window.__omaRad.ITEMS.length].name, idx);
    await page.click("#spinBtn");
    await page.clock.runFor(4600 + 100); // erste Phase vorbei (4600 ms bei Dauer-Zufall 0)
    for (let t = 0; t < 600; t += 100) {
      expect((await pointerItem(page)).name, `beim Wackeln (+${t} ms)`).toBe(before);
      await expect(page.locator("#overlay")).not.toHaveClass(/show/);
      await page.clock.runFor(100);
    }
    const res = await waitForResult(page);
    expect(res.name).toBe("Lasagne");
    expect((await pointerItem(page)).name).toBe("Lasagne");
  });

  test("Ohne Spannung: Rad läuft gleichmäßig aus, ohne Rückwärts-Ruckler und ohne Sprung am Ende", async ({ page, openAt }) => {
    await openAt(page, MONDAY);
    const r = await randomFor(page, "Gulasch");
    await page.evaluate((q) => window.__queue(q), [r, 0.95, 0.5, 0, 0]); // keine Spannung → kein Abstand-Zufall
    await page.click("#spinBtn");
    let prev = await rotation(page);
    let lastStep = Infinity;
    for (let t = 0; t < 5300; t += 50) {
      await page.clock.runFor(50);
      const now = await rotation(page);
      expect(now, `bei ${t} ms rückwärts`).toBeGreaterThanOrEqual(prev - 1e-9);
      lastStep = now - prev;
      prev = now;
    }
    const res = await waitForResult(page);
    expect(res.name).toBe("Gulasch");
    expect(lastStep, "letzter Schritt vor dem Stillstand").toBeLessThan(0.5);
    expect(Math.abs((await rotation(page)) - prev), "Sprung beim Ergebnis").toBeLessThan(0.5);
  });

  test("Während des Drehens: Knopf gesperrt, mehrfaches Tippen dreht nur einmal", async ({ page, openAt }) => {
    await openAt(page, MONDAY);
    await page.evaluate(() => window.__seed(5));
    await page.evaluate(() => {
      document.getElementById("spinBtn").click();
      document.getElementById("spinBtn").click();
      document.getElementById("hub").click();
    });
    await page.clock.runFor(300);
    await expect(page.locator("#spinBtn")).toBeDisabled();
    await expect(page.locator("#spinBtn")).toHaveText("🎅 Dreht sich…");
    await page.evaluate(() => document.getElementById("hub").click());
    const res = await waitForResult(page);
    const rec = (await days(page))["2026-12-07"];
    expect(rec.s, "Anzahl Drehungen").toBe(1);
    expect(rec.x).toEqual([res.name]);
    await expect(page.locator("#spinBtn")).toBeEnabled();
  });

  test("Auch die Mitte des Rads (Nabe) startet die Drehung", async ({ page, openAt }) => {
    await openAt(page, MONDAY);
    const res = await spinTo(page, "Milchreis", { via: "hub" });
    expect(res.shown).toBe(true);
    expect(res.name).toBe("Milchreis");
  });

  test("Echtes Antippen (Touch/Klick) funktioniert", SCREEN, async ({ page, openAt }, testInfo) => {
    await openAt(page, MONDAY);
    const r = await randomFor(page, "Pfannkuchen");
    await page.evaluate((q) => window.__queue(q), [r]);
    if (testInfo.project.use.hasTouch) await page.locator("#spinBtn").tap();
    else await page.locator("#spinBtn").click();
    const res = await waitForResult(page);
    expect(res.name).toBe("Pfannkuchen");
  });

  test("Handy drehen (Querformat) – nichts ragt heraus", SCREEN, async ({ page, openAt }) => {
    await openAt(page, MONDAY);
    const vp = page.viewportSize();
    await page.setViewportSize({ width: vp.height, height: vp.width });
    await page.clock.runFor(500);
    expect(await overflow(page)).toEqual({ doc: 0, body: 0, scrollX: 0 });
    const res = await spinTo(page, "Kartoffelsuppe");
    expect((await pointerItem(page)).name).toBe(res.name);
    expect(await overflow(page)).toEqual({ doc: 0, body: 0, scrollX: 0 });
  });
});

test.describe("Weniger Bewegung (Bedienungshilfe)", () => {
  test.use({ reducedMotion: "reduce" });

  test("Kurze Drehung ohne Spannung, kein Konfetti, kein Schnee – Ergebnis stimmt", async ({ page, openAt }) => {
    await openAt(page, MONDAY);
    const r = await randomFor(page, "Bolognese");
    await page.evaluate((q) => window.__queue(q), [r]);
    await page.click("#spinBtn");
    await page.clock.runFor(1500);
    await expect(page.locator("#overlay")).toHaveClass(/show/);
    const res = await waitForResult(page);
    expect(res.name).toBe("Bolognese");
    expect((await pointerItem(page)).name).toBe("Bolognese");
  });
});

test("Ohne Web-Audio (sehr alte Browser) dreht das Rad trotzdem", async ({ page, context, openAt }) => {
  await context.addInitScript(() => { delete window.AudioContext; delete window.webkitAudioContext; });
  await openAt(page, MONDAY);
  const res = await spinTo(page, "Lasagne");
  expect(res.name).toBe("Lasagne");
});

test.describe("Ton", () => {
  // Töne zählen klappt nur in Chromium zuverlässig (Test-Safari hat je nach System kein Audio)
  test.skip(({ browserName }) => browserName !== "chromium", "nur Chromium");

  // Zählt erzeugte Töne, ohne dass wirklich etwas abgespielt werden muss
  const COUNT_SOUNDS = () => {
    window.__sounds = 0;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      const orig = AC.prototype.createOscillator;
      AC.prototype.createOscillator = function () { window.__sounds++; return orig.call(this); };
    }
  };

  test("Ticken beim Drehen und Glöckchen beim Ergebnis", async ({ page, context, openAt }) => {
    await context.addInitScript(COUNT_SOUNDS);
    await openAt(page, MONDAY);
    await spinTo(page, "Lasagne");
    const n = await page.evaluate(() => window.__sounds);
    // 11 Glöckchen-Töne à 3 Obertöne = 33, dazu mindestens 20 Ticks
    expect(n).toBeGreaterThan(53);
  });

  test("Glocke oben rechts schaltet den Ton aus – und das bleibt gespeichert", async ({ page, context, openAt }) => {
    await context.addInitScript(COUNT_SOUNDS);
    await openAt(page, MONDAY);
    await expect(page.locator("#soundToggle")).toHaveText("🔔");
    await page.click("#soundToggle");
    await expect(page.locator("#soundToggle")).toHaveText("🔕");
    await expect(page.locator("#soundToggle")).toHaveAttribute("aria-label", "Ton an");
    await openAt(page, MONDAY, { reload: true });
    await expect(page.locator("#soundToggle")).toHaveText("🔕");
    await spinTo(page, "Lasagne");
    expect(await page.evaluate(() => window.__sounds), "kein einziger Ton").toBe(0);
    await closeCard(page);
    await page.click("#soundToggle");
    await expect(page.locator("#soundToggle")).toHaveText("🔔");
    expect(await page.evaluate(() => window.__sounds), "Probe-Tick beim Einschalten").toBe(1);
  });

  test("iPhone: Ton auch bei Stumm-Schalter (audioSession = playback)", async ({ page, context, openAt }) => {
    await context.addInitScript(() => {
      window.__session = { type: "auto" };
      Object.defineProperty(navigator, "audioSession", { value: window.__session, configurable: true });
    });
    await openAt(page, MONDAY);
    await spinTo(page, "Lasagne");
    expect(await page.evaluate(() => window.__session.type)).toBe("playback");
  });

  test.describe("Ältere iPhones ohne audioSession", () => {
    test.use({
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1",
      hasTouch: true,
      isMobile: true,
    });
    test("Stilles Audio im Hintergrund hält den Lautsprecher offen", async ({ page, context, openAt }) => {
      await context.addInitScript(() => {
        window.__played = [];
        HTMLMediaElement.prototype.play = function () { window.__played.push({ loop: this.loop, src: this.src.slice(0, 5) }); return Promise.resolve(); };
        HTMLMediaElement.prototype.pause = function () {};
      });
      await openAt(page, MONDAY);
      await spinTo(page, "Lasagne");
      const played = await page.evaluate(() => window.__played);
      expect(played.length).toBeGreaterThan(0);
      expect(played[0]).toEqual({ loop: true, src: "blob:" });
    });
  });

});
