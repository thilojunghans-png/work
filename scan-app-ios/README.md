# Scan & Ablage (iPhone App, Version 0.1)

Native SwiftUI App: Dokument drüberhalten, Seite wird automatisch erkannt, begradigt und
zugeschnitten. Danach liest die App den Text (OCR), schlägt Datum, Absender, Dokumentart,
Dateinamen und Zielordner vor und legt ein **durchsuchbares PDF** in einem Ordner deiner Wahl
in **iCloud Drive** ab. Alles läuft auf dem iPhone, nichts geht an einen Server.

## Was die App kann

| Schritt | Technik |
|---|---|
| Seite automatisch erkennen, auslösen, begradigen, zuschneiden, mehrere Seiten | VisionKit `VNDocumentCameraViewController` |
| Fotos aus der Mediathek importieren und entzerren | Vision `VNDetectDocumentSegmentationRequest` + Core Image |
| Texterkennung Deutsch/Englisch | Vision `VNRecognizeTextRequest` |
| Datum, Absender, Art, Betreff ableiten | `DocumentAnalyzer.swift` (Regeln, offline) |
| Dateiname und Ordner aus Vorlage | `FileNamer.swift`, in den Einstellungen änderbar |
| PDF mit unsichtbarer Textebene (Spotlight/Dateien-Suche findet Inhalte) | `PDFBuilder.swift` |
| Ablage in iCloud Drive | einmal gewählter Ordner, `StorageManager.swift` |

Ablauf: **Scannen → Prüfen (Vorschlag anpassen) → Speichern** oder „Speichern & nächstes scannen“
für Stapel. Mit „Automatisch ablegen“ in den Einstellungen entfällt der Prüfschritt, sobald Datum,
Absender und Art sicher erkannt wurden.

Beispiel: Vodafone-Rechnung vom 03.11.2026 ohne Betreffzeile → `Rechnungen/2026/2026-11-03_Vodafone_Rechnung.pdf`, mit „Betreff: Mobilfunk Oktober“ → `…/2026-11-03_Vodafone_Mobilfunk Oktober.pdf`

## Annahmen (bitte prüfen)

- **Namensschema** `{datum}_{absender}_{betreff}`, also `JJJJ-MM-TT_Firma_Betreff` wie in der bestehenden Mac-Ablage. Ohne erkannten Betreff steht dort die Dokumentart. **Ordner** `{kategorie}/{jahr}`. Beides ist in den Einstellungen änderbar.
- **Kategorien**: Rechnungen, Verträge, Versicherungen, Steuern, Gehalt, Bank, Gesundheit, Wohnen, Auto, Behörden, Sonstiges.
  Schlüsselwörter stehen in `ScanAblage/Services/DocumentAnalyzer.swift`.
- **iCloud über einen gewählten Ordner** statt eines eigenen iCloud-Containers. Grund: Das funktioniert
  mit einer kostenlosen Apple-ID. Ohne gewählten Ordner speichert die App unter „Auf meinem iPhone/ScanAblage“.
- Mindestversion **iOS 17**, nur iPhone, Hochformat.
- Kein App-Icon hinterlegt (Platzhalter).

## In Xcode bauen und aufs iPhone bringen

Voraussetzung: Mac mit **Xcode 16 oder neuer** (kostenlos im Mac App Store), iPhone mit iOS 17+, USB-Kabel.

1. Repository klonen oder als ZIP laden, dann `scan-app-ios/ScanAblage.xcodeproj` doppelklicken.
2. In Xcode links das Projekt **ScanAblage** wählen → Target **ScanAblage** → Reiter **Signing & Capabilities**.
3. Bei **Team** deine Apple-ID wählen (falls leer: „Add an Account…“ und mit der Apple-ID anmelden;
   ein kostenloses „Personal Team“ reicht).
4. Falls Xcode meldet, die Bundle ID sei vergeben: unter **Bundle Identifier** etwas Eigenes eintragen,
   z.B. `de.deinname.scanablage`.
5. iPhone per Kabel anschließen, entsperren, „Diesem Computer vertrauen“ bestätigen.
6. Auf dem iPhone **Einstellungen → Datenschutz & Sicherheit → Entwicklermodus** einschalten (Neustart nötig).
7. Oben in Xcode dein iPhone als Ziel wählen und **▶︎ (Cmd+R)** drücken.
8. Beim ersten Start auf dem iPhone: **Einstellungen → Allgemein → VPN & Geräteverwaltung** → dein
   Entwicklerprofil → „Vertrauen“.
9. In der App oben auf **Ablageort** tippen und einen Ordner in iCloud Drive wählen (z.B. neu angelegt: `Dokumente/Ablage`).

Hinweise:
- Mit kostenloser Apple-ID läuft die App **7 Tage**, danach einfach erneut aus Xcode starten.
  Mit dem Apple Developer Program (99 €/Jahr) ein Jahr lang und auch über TestFlight.
- Die Kamera-Erkennung funktioniert nur auf einem echten iPhone, nicht im Simulator.
  Im Simulator kann man mit „Fotos importieren“ testen.
- Falls das Projekt sich nicht öffnen lässt: `brew install xcodegen`, dann in `scan-app-ios/` `xcodegen` ausführen.

## Aufbau

```
scan-app-ios/
├── ScanAblage.xcodeproj
├── project.yml              (Reserve für XcodeGen)
└── ScanAblage/
    ├── App/                 App-Start und Ablaufsteuerung (AppModel)
    ├── Models/ScanDraft     ein gescanntes Dokument vor dem Speichern
    ├── Services/            OCR, Analyse, Dateinamen, PDF, Speichern, Foto-Entzerrung
    └── Views/               Startseite, Kamera, Prüfen, Einstellungen
```

## Ideen für die nächsten Versionen

- **Apple Intelligence (Foundation Models, iOS 26)** auf dem Gerät für bessere Erkennung von Absender,
  Art und einer kurzen Zusammenfassung, Regeln bleiben als Rückfall.
- **Betrag und Fälligkeit** erkennen (Rechnungen), optional Erinnerung im Kalender oder in Erinnerungen.
- **Eigene Regeln lernen**: Wenn du einen Vorschlag korrigierst, merkt sich die App Absender → Ordner.
- **Stapelscan mit Trennblatt**: viele Dokumente am Stück scannen, automatisch aufteilen.
- **Kurzbefehle/Siri**: „Dokument scannen“ direkt vom Sperrbildschirm.
- **Doppelte erkennen**, bevor ein Dokument zweimal abgelegt wird.
- **Second-Brain-Anbindung**: zu jedem PDF eine kleine Markdown-Notiz mit Eckdaten.
