# 🎄 Oma Heidis Weihnachts-Kochstube

Ein Glücksrad für die ewige Frage: **„Was magst denn essen?“**
Einmal drehen, und das Christkind entscheidet, was Oma Heidi heute kocht.

**Live:** https://felixmk99.github.io/oma-heidis-kochstube/

## Was die Seite kann

- **Glücksrad** mit allen Gerichten aus Omas Liste
- **Plan statt Eintragen:** Jede Drehung zählt automatisch für den nächsten Essenstag
  (Mo, Di, Mi; am Essenstag selbst bis 14 Uhr für heute). Die letzte Drehung gewinnt.
  Oben steht groß „📅 Morgen gibt's: …“. War es doch was anderes: **✏️ ändern** antippen
  oder unten im Verlauf einen Tag antippen und das richtige Gericht wählen.
- **Keine Wiederholung:** Was an den letzten 2 Essenstagen dran war (oder für diesen Tag schon gedreht wurde), kommt nicht
- **Fairer Zufall:** Je länger es ein Gericht nicht gab, desto größer seine Chance
  (1 Woche her → 4×, 2 Wochen → 9×, 4 Wochen → 25× so wahrscheinlich)
- **Joker-Felder** (golden, je ca. 3 %): 👵 Oma entscheidet · 🌟 Wunschessen · 👴 Opa wünscht sich was · 🍰 Doppelt Nachtisch (danach wird die Hauptspeise gedreht)
- **Spannung:** Meistens bleibt das Rad erst knapp vor dem Ziel stehen, wackelt … und rutscht dann doch noch ein Feld weiter
- **Gemeinsamer Verlauf** für Oma und Enkel (optional, siehe unten)
- Ergebnis per **WhatsApp** verschicken, fürs **iPhone** gemacht, Schnee, Lichterkette, Konfetti und „Jingle Bells“

## Gerichte ändern

In `index.html` die Liste `DISHES` bearbeiten. Jede Zeile ist ein Gericht:

```js
{ name: "Schnitzel", e: "🥩", q: "Plattgeklopft, paniert, perfekt." },
```

`name` = Name, `e` = Emoji, `q` = Spruch, optional `short` = kürzerer Name fürs Rad.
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

## Online stellen

GitHub Pages: Settings → Pages → *Deploy from a branch* → `main`, `/ (root)`.
Jede Änderung auf `main` ist nach ca. 1–2 Minuten live.
