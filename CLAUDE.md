# Oma Heidis Weihnachts-Kochstube – Hinweise für Claude

Weihnachtliches Glücksrad, das auswählt, was Oma Heidi zum Mittagessen kocht (Mo/Di/Mi).
Eine einzige Datei `index.html` (HTML, CSS, JS inline), gehostet über GitHub Pages:
https://felixmk99.github.io/oma-heidis-kochstube/

## Arbeitsweise (vom Besitzer so gewünscht)

- **Direkt auf `main` committen und pushen.** Keine Pull Requests und keine Nebenzweige,
  außer der Besitzer verlangt es ausdrücklich.
- Der Besitzer ist GitHub-Anfänger: auf Deutsch, einfach erklären, was du machst und was er tun muss.
- Commits als `Felixmk99 <Felixmk99@users.noreply.github.com>`.

## Tests – vor jedem Push Pflicht

- Einmalig `npm install` (installiert Playwright und setzt `core.hooksPath` auf `.githooks`).
- `git push` startet automatisch `npm run test:chromium` (Hook `.githooks/pre-push`).
  Schlägt ein Test fehl: Fehler beheben, **nicht** mit `--no-verify` umgehen.
- Bei GitHub läuft `.github/workflows/tests-und-veroeffentlichen.yml`: alle Tests inkl. WebKit
  (Safari), und nur bei Erfolg wird die Seite veröffentlicht (Pages-Quelle „GitHub Actions“).
- Jede Verhaltensänderung braucht passende Tests in `tests/*.spec.js`:
  - `inhalt` – Gerichte/Joker-Listen, Rad-Aufbau, Vorschaubild, Firebase-Regeln, Adventskalender-Sprüche
  - `regeln` – Essenstage, 14-Uhr-Grenze, keine Wiederholung, Fleischpause, fairer Zufall, Langzeit-Simulation
  - `rad` – Drehung, Löffel = Ergebnis, Spannung, keine Seitenverbreiterung, Ton (läuft auch auf
    kleinem iPhone und Computer)
  - `ergebnis` – Karte, WhatsApp-Text, Nachdreh-Sprüche, Fleischpause-Hinweis, Joker, alte Nachtisch-Einträge
  - `plan` – Plan oben, Verlauf-Chips, von Hand ändern, Datums-Sprüche, Adventssonntage, Türchen
  - `woche` – „Ganze Woche“: Umschalter, Tage wählen, pro Tag drehen + zweite Chance, geplante Tage
    bleiben/neu drehen, Wochenplan-Karte, Joker eintragen (Regeln dazu in `regeln`, Layout in `rad`)
  - `sync` – zwei Handys, Funkloch, verweigerte Rechte, kaputte Daten, Uhr-Abweichung
  - `robust` – kaputter/voller/gesperrter Speicher, Neuladen beim Drehen
- Tempo: Standardmäßig laufen die Tests mit „Bewegung reduzieren“ (kurze Drehung, kein Schnee/Konfetti).
  Nur `rad.spec.js` prüft die volle Animation. Tests mit Tag `@bildschirm` laufen zusätzlich auf
  kleinem iPhone und Computer; WebKit (nur bei GitHub) prüft `inhalt`, `rad`, `ergebnis`, `plan`, `woche`.
  Neue Tests schlank halten: ganzer Lauf soll lokal unter ca. 2 Minuten bleiben.
- `tests/helpers.js`: nachgebaute Firebase-Datenbank (prüft die Regeln aus `firebase-regeln.json`),
  steuerbarer Zufall (`__seed`, `__queue`), Fake-Uhr. `spinTo(page, "Gericht")` dreht gezielt.
- Gerichte umbenennen/hinzufügen: Listen in `tests/inhalt.spec.js` mit anpassen (auch die Fleisch-Liste).
  Umbenennen trennt alte Verlaufseinträge vom Gericht (sie werden dann übersprungen).
- Testbilder, `test-results/`, `playwright-report/` nie committen (stehen in `.gitignore`).

## Wichtige Stellen in `index.html`

- `DISHES`, `JOKERS`, `JOKER_CHANCE`, `NO_REPEAT_DAYS`, `LUNCH_DAYS`, `CUTOFF_HOUR`, `SHARED_DB_URL`.
- Fleischpause: `fleisch: true` in `DISHES` (8 Gerichte, Joker nie). `meatNeighbor(days, k)` prüft den
  Essenstag direkt davor/danach (Mo↔Di, Di↔Mi; freier Tag/Wochenende unterbricht). `pickIndex` sortiert
  dann Fleisch aus und lockert das nur, wenn sonst nichts übrig wäre. Hinweis auf der Karte: `#meatNote`.
  Von Hand eintragen bleibt frei.
- `DAILY_DEC` (31 Sprüche, 1.–31.12.) und `DAILY_JAN` (6 Sprüche, 1.–6.1.): Tagesspruch unterm Rad
  („Türchen 7“ usw.). Jeder Spruch nur einmal, höchstens 90 Zeichen. `adventOf` erkennt die Adventssonntage.
- Wochenplanung: `weekMode` (gemerkt in `omaHeidi.mode.v1`), `weekDaysOf` (ab nächstem Essenstag bis Mi),
  `weekSkip`/`weekRedo` (weggelassene bzw. neu zu drehende Tage), `spinTarget`, `pickIndex(now, forDay)`
  sperrt auch Gerichte anderer Tage derselben Woche (gilt auch bei „Ein Tag“). Kein neues Datenformat:
  geplante Tage sind normale Tages-Einträge in der Zukunft. Texte: `WEEK_QUIPS`, `JOKER_OPEN`.
- Verlauf pro Essenstag `{ n, t, s, x, p? }` in `localStorage` (`omaHeidi.plan.v2`) und Firebase
  (`oma-heidi/days/JJJJ-MM-TT`). Zusammenführen: neuestes `t` gewinnt, `x` wird vereinigt.
  Alte Einträge können noch `d` vom entfernten Joker „Doppelt Nachtisch“ haben – wird ignoriert
  (die Firebase-Regeln erlauben `d` weiterhin, damit nichts neu eingefügt werden muss).
- `window.__omaRad` ist die Test-Schnittstelle – nicht entfernen.
- Änderungen an `firebase-regeln.json` muss der Besitzer selbst in der Firebase-Konsole einfügen.

## Veröffentlichung prüfen

Aus dem Container sind github.io und Firebase nicht erreichbar. Stattdessen:
`gh api repos/Felixmk99/oma-heidis-kochstube/actions/runs?per_page=3` – beide Jobs müssen
`success` sein.
