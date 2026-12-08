# 🎄 Oma Heidis Weihnachts-Kochstube

Ein Glücksrad für die ewige Frage: **„Was magst denn essen?“**
Einmal drehen, und das Christkind entscheidet, was Oma Heidi heute kocht.

**Live:** https://felixmk99.github.io/oma-heidis-kochstube/

## Was die Seite kann

- **Glücksrad** mit allen Gerichten aus Omas Liste
- **Plan statt Eintragen:** Jede Drehung zählt automatisch für den nächsten Essenstag
  (Mo, Di, Mi; am Essenstag selbst bis 14 Uhr für heute). Die letzte Drehung gewinnt.
  Oben steht groß „📅 Morgen gibt's: …“. War es doch was anderes: **✏️ ändern** antippen
  oder unten im Verlauf einen Tag antippen und das richtige Gericht wählen
  (oder „🚫 Kein Oma-Essen“, falls es ausfiel – lässt sich jederzeit zurückändern).
- **Ganze Woche planen:** Unter dem Dreh-Knopf auf **„📅 Ganze Woche“** umschalten (jedes Handy merkt sich das).
  Dann Mo/Di/Mi antippen, die gedreht werden sollen, und für jeden Tag einzeln drehen
  („🎄 Montag drehen!“ → Ergebnis mit zweiter Chance → **✅ Eintragen** → „🎄 Dienstag drehen!“ …).
  Am Ende kommt **„📋 Der Wochenplan steht!“** zum Verschicken per WhatsApp – ideal zum Einkaufen.
  Schon geplante Tage bleiben; antippen = neu drehen. Bei einem Joker lässt sich das Gericht gleich
  oder später eintragen. Geplant wird ab dem nächsten Essenstag bis Mittwoch (ab Mi 14 Uhr die nächste Woche).
- **Keine Wiederholung:** Was an den letzten 2 Essenstagen dran war, für diesen Tag schon gedreht wurde
  oder in derselben Woche schon geplant ist, kommt nicht
- **Fleischpause:** Nie zweimal direkt hintereinander Fleisch (Mo→Di, Di→Mi) – auch beim Planen der
  ganzen Woche. Dann steht auf der Karte z. B. „🥦 Fleischpause – am Montag gab's schon Gulasch!“
  Ein freier Tag oder das Wochenende dazwischen zählt als Pause. Von Hand eintragen geht immer.
- **Fairer Zufall:** Je länger es ein Gericht nicht gab, desto größer seine Chance
  (1 Woche her → 4×, 2 Wochen → 9×, 4 Wochen → 25× so wahrscheinlich)
- **Joker-Felder** (golden, je ca. 3 %): 👵 Oma entscheidet · 👴 Opa wünscht sich was
- **Spannung:** Meistens bleibt das Rad erst knapp vor dem Ziel stehen, wackelt … und rutscht dann doch noch ein Feld weiter
- **Gemeinsamer Verlauf** für Oma und Enkel (optional, siehe unten) – inklusive Wochenplan
- **Adventskalender:** Unter dem Countdown jeden Tag vom 1.12. bis 6.1. ein eigener Spruch
- Ergebnis per **WhatsApp** verschicken, fürs **iPhone** gemacht, Schnee, Lichterkette, Konfetti und „Jingle Bells“

## Gerichte ändern

In `index.html` die Liste `DISHES` bearbeiten. Jede Zeile ist ein Gericht:

```js
{ name: "Schnitzel", e: "🥩", fleisch: true, q: "Plattgeklopft, paniert, perfekt." },
```

`name` = Name, `e` = Emoji, `q` = Spruch, optional `short` = kürzerer Name fürs Rad,
optional `fleisch: true` = Gericht mit Fleisch (für die Fleischpause).
Das Rad passt sich automatisch an. Die Joker stehen direkt darunter in `JOKERS`.

Essenstage und Uhrzeit-Grenze: `LUNCH_DAYS` (1 = Montag … 0 = Sonntag) und `CUTOFF_HOUR`.

## Gemeinsamer Verlauf (Firebase, kostenlos)

Ist eingerichtet (`SHARED_DB_URL` in `index.html`). Unter „Zuletzt bei Oma“ zeigt die Seite,
ob es klappt: „🔗 Gemeinsamer Verlauf mit Oma“, „📴 keine Verbindung“ oder
„⚠️ Datenbank verweigert“ (dann stimmen die Regeln nicht).

Ohne `SHARED_DB_URL` merkt sich jedes Handy seinen eigenen Verlauf. Einrichtung:

1. Auf https://console.firebase.google.com ein Projekt anlegen (Google Analytics nicht nötig).
2. **Realtime Database** erstellen (Standort Belgien / `europe-west1`, „gesperrter Modus“).
3. Im Tab **Regeln** den Inhalt von [`firebase-regeln.json`](firebase-regeln.json) einfügen → **Veröffentlichen**.
4. Die Datenbank-Adresse (z. B. `https://…-default-rtdb.europe-west1.firebasedatabase.app`)
   in `index.html` bei `SHARED_DB_URL` eintragen.

Gespeichert werden nur Datum, Gericht und Anzahl der Drehungen.

## Automatische Tests

Im Ordner `tests/` stehen über 100 automatische Prüfungen (mit [Playwright](https://playwright.dev)),
die die Seite wie ein echtes Handy bedienen: drehen, Joker, Plan und 14-Uhr-Grenze, Wochenplanung,
keine Wiederholung, fairer Zufall (Simulation über 600 Essenstage), zwei Handys mit gemeinsamem
Verlauf, Funkloch, kaputte Daten, Ton, Querformat, kleines iPhone, Computer …
Die Firebase-Datenbank wird dabei nachgebaut und prüft jeden Schreibversuch nach denselben Regeln
wie `firebase-regeln.json`.

```bash
npm install            # einmalig: Test-Werkzeuge + automatische Prüfung vor jedem Hochladen
npm run test:chromium  # alle Tests in Chromium (ein paar Minuten)
npm test               # alles, was eingestellt ist (bei GitHub zusätzlich Safari/WebKit)
```

Es gibt zwei Sicherungen:

1. **Vor dem Hochladen** (`.githooks/pre-push`): `git push` startet die Tests. Schlägt einer fehl,
   wird nichts hochgeladen.
2. **Bei GitHub** (`.github/workflows/tests-und-veroeffentlichen.yml`): Nach jedem Hochladen laufen
   alle Tests nochmal – auch mit Safari-Technik (WebKit) wie auf dem iPhone. **Nur wenn alles grün
   ist, wird die Webseite veröffentlicht.** Den Stand siehst du im Tab *Actions*.

## Online stellen

GitHub Pages: Settings → Pages → *Source:* **GitHub Actions**.
Dann veröffentlicht der Workflow oben die Seite – aber nur, wenn alle Tests bestanden sind.
Jede Änderung auf `main` ist nach ca. 3–4 Minuten live (Tests + Veröffentlichen).
