# Scan Ablage – Dokumente scannen und als PDF ablegen

Web-App (PWA) für das iPhone: Dokument fotografieren, automatisch zuschneiden und aufbereiten,
Text erkennen und als durchsuchbare PDF ablegen. Läuft ohne Server und Konto, alle Daten bleiben auf dem Gerät
(IndexedDB) und die App funktioniert offline.

## Funktionen

| Schritt | Was passiert |
| --- | --- |
| **Aufnehmen** | Kamera (`Foto aufnehmen`) oder Auswahl aus Fotos/Dateien, auch mehrere Bilder auf einmal |
| **Zuschneiden** | Blattrand wird automatisch erkannt (helles Papier vor dunklerem Untergrund). Ecken per Finger verschiebbar, mit Lupe |
| **Entzerren** | Perspektivkorrektur auf ein gerades Rechteck |
| **Aufbereiten** | Filter *Dokument* (Papier weiß, Schatten weg, Farben bleiben), *Farbe*, *Graustufen*, *Schwarz-Weiß*, *Original*; Drehen |
| **Mehrere Seiten** | Seiten hinzufügen, sortieren, nachbearbeiten, löschen. Der laufende Scan bleibt gespeichert, auch wenn iOS die App beendet |
| **Texterkennung** | Tesseract.js (Deutsch) direkt auf dem iPhone, keine Cloud |
| **Automatische Angaben** | Vorschlag für Kategorie, Datum, Absender, Betrag und Titel aus dem erkannten Text |
| **PDF** | Eigene PDF-Erzeugung mit unsichtbarer Textebene: die PDF ist durchsuchbar und Text lässt sich kopieren |
| **Ablage** | Liste mit Volltextsuche, Kategorien als Filter, Detailansicht, Bearbeiten, Löschen |
| **In Dateien sichern** | Teilen-Menü von iOS, z. B. „In Dateien sichern“ → iCloud Drive. Dateiname: `2026-11-03_Stadtwerke_Rechnung.pdf (Schema wie die Mac-Ablage: JJJJ-MM-TT_Firma_Betreff)` |
| **Backup** | Alle Dokumente als eine Datei exportieren und wiederherstellen |

## Auf dem iPhone nutzen

1. App über HTTPS bereitstellen (siehe unten) und in **Safari** öffnen. Kamera und Offline-Modus brauchen HTTPS.
2. **Teilen → „Zum Home-Bildschirm“**.
3. Von dort starten. Nur so bleiben die Daten dauerhaft gespeichert.

## Bereitstellen

Reines HTML/CSS/JavaScript ohne Build-Schritt.

- **GitHub Pages:** *Settings → Pages → Deploy from branch*. Die App liegt dann unter `…github.io/work/scan-web/`.
  Für private Repositories braucht GitHub Pages einen kostenpflichtigen Plan.
- **Alternativ:** Ordner `scan-web/` auf Netlify, Cloudflare Pages o. Ä. hochladen.
- **Lokal testen:** `cd scan-web && python3 -m http.server 8090` und `http://localhost:8090` öffnen.

Nach Änderungen an Dateien die Versionsnummer `CACHE` in `sw.js` erhöhen.

## Aufbau

```
scan-web/
├── index.html, styles.css, manifest.webmanifest, sw.js, icons/
├── js/
│   ├── app.js            Routing und Aktionen
│   ├── store.js          Laufender Scan und abgelegte Dokumente
│   ├── db.js             IndexedDB
│   ├── config.js         Kategorien mit Stichworten, Filter, Qualitätsstufen
│   ├── backup.js, ui.js, util.js, icons.js
│   ├── scan/
│   │   ├── image.js      Laden, Randerkennung, Entzerrung, Filter (ohne Bibliothek)
│   │   ├── editor.js     Vollbild-Editor Zuschnitt und Aufbereitung
│   │   ├── ocr.js        Texterkennung (Tesseract.js)
│   │   ├── classify.js   Kategorie, Datum, Absender, Betrag, Dateiname
│   │   └── pdf.js        PDF-Erzeugung mit Textebene
│   └── views/            home (Ablage), scan, doc, mehr
└── vendor/tesseract/     Tesseract.js 7.0.0 (Apache 2.0), Sprachdaten Deutsch (best_int)
```

Teilen der Daten mit Dritten findet nicht statt. Die Texterkennung lädt nur Dateien vom eigenen Server.
