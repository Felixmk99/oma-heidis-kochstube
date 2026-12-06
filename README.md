# 🎄 Oma Heidis Weihnachts-Kochstube

Ein Glücksrad für die ewige Frage: **„Was magst denn essen?“**
Einmal drehen, und das Christkind entscheidet, was Oma Heidi heute kocht.

**Live:** https://felixmk99.github.io/oma-heidis-kochstube/

## Was die Seite kann

- **Glücksrad** mit allen Gerichten aus Omas Liste
- **Keine Wiederholung:** Was an den letzten 2 Essenstagen dran war (oder heute schon gedreht wurde), kommt nicht
- **Fairer Zufall:** Je länger es ein Gericht nicht gab, desto größer seine Chance
  (1 Woche her → 4×, 2 Wochen → 9×, 4 Wochen → 25× so wahrscheinlich)
- **Joker-Felder** (golden, je ca. 3,5 %): 👵 Oma entscheidet · 🌟 Wunschessen · 🍰 Doppelt Nachtisch (danach wird die Hauptspeise gedreht)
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

## Gemeinsamer Verlauf (Firebase, kostenlos)

Ohne Einrichtung merkt sich jedes Handy seinen eigenen Verlauf.
Für einen gemeinsamen Verlauf:

1. Auf https://console.firebase.google.com ein Projekt anlegen (Google Analytics nicht nötig).
2. **Realtime Database** erstellen (Standort Belgien / `europe-west1`, „gesperrter Modus“).
3. Im Tab **Regeln** den Inhalt von [`firebase-regeln.json`](firebase-regeln.json) einfügen → **Veröffentlichen**.
4. Die Datenbank-Adresse (z. B. `https://…-default-rtdb.europe-west1.firebasedatabase.app`)
   in `index.html` bei `SHARED_DB_URL` eintragen.

Gespeichert werden nur Datum, Gericht und Anzahl der Drehungen.

## Online stellen

GitHub Pages: Settings → Pages → *Deploy from a branch* → `main`, `/ (root)`.
Jede Änderung auf `main` ist nach ca. 1–2 Minuten live.
