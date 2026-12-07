// Automatische Tests für Oma Heidis Weihnachts-Kochstube.
//   npm test               → alle Tests (in GitHub Actions auch mit WebKit = Safari/iPhone)
//   npm run test:chromium  → nur Chromium (schneller, z. B. vor jedem Hochladen)
//   ECHTE_SCHRIFT=1 npm run test:chromium → mit den echten Google-Schriften (braucht Internet)
const { defineConfig, devices } = require("@playwright/test");

const withWebkit = !!(process.env.CI || process.env.WEBKIT);
const iphone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 };

module.exports = defineConfig({
  testDir: "./tests",
  timeout: 120_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: process.env.CI ? 4 : "75%",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "off",
    screenshot: "only-on-failure",
    // Kurze Drehung ohne Schnee/Konfetti (wie „Bewegung reduzieren“ am iPhone) – spart viel Zeit.
    // Die volle Animation prüft rad.spec.js.
    reducedMotion: "reduce",
  },
  webServer: {
    command: "node tests/server.js",
    url: "http://127.0.0.1:4173/index.html",
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: "iphone-chromium", use: { browserName: "chromium", ...iphone } },
    // Andere Bildschirmgrößen: nur die Tests, bei denen die Größe eine Rolle spielt (@bildschirm)
    { name: "iphone-se-chromium", testMatch: /rad\.spec/, grep: /@bildschirm/, use: { browserName: "chromium", ...iphone, viewport: { width: 375, height: 667 } } },
    { name: "desktop-chromium", testMatch: /rad\.spec/, grep: /@bildschirm/, use: { browserName: "chromium", viewport: { width: 1280, height: 800 } } },
    // Safari-Technik: alles, was im Browser anders aussehen oder sich anders verhalten kann.
    // Reine Rechenlogik (regeln, sync, robust) läuft überall gleich und wird nur in Chromium geprüft.
    ...(withWebkit ? [{ name: "iphone-webkit", testMatch: /(inhalt|rad|ergebnis|plan|woche)\.spec/, use: { ...devices["iPhone 13"] } }] : []),
  ],
});
