# 🎄 Oma Heidis Weihnachts-Kochstube

Ein Glücksrad für die ewige Frage: **„Was magst denn essen?“**
Einmal drehen, und das Christkind entscheidet, was Oma Heidi heute kocht.

**Live:** https://felixmk99.github.io/oma-heidis-kochstube/

## Was die Seite kann

- Glücksrad mit allen Gerichten aus Omas Liste, zufällig ausgewählt
- Die letzten 3 Gerichte kommen nicht direkt nochmal dran
- Ergebnis mit einem Knopf per WhatsApp verschicken
- Für das iPhone gemacht (lässt sich auch zum Home-Bildschirm hinzufügen)
- Schnee, Lichterkette, Konfetti und „Jingle Bells“ (Ton oben rechts abschaltbar)

## Gerichte ändern

In `index.html` die Liste `DISHES` bearbeiten. Jede Zeile ist ein Gericht:

```js
{ name: "Schnitzel", e: "🥩", q: "Plattgeklopft, paniert, perfekt." },
```

`name` = Name, `e` = Emoji, `q` = Spruch, optional `short` = kürzerer Name fürs Rad.
Das Rad passt sich automatisch an die Anzahl der Gerichte an.

## Online stellen (GitHub Pages)

Settings → Pages → *Deploy from a branch* → Branch `main`, Ordner `/ (root)` → Save.
