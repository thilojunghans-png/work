// Kategorien, Erkennungsregeln und Standard-Einstellungen.

export const APP_NAME = 'Scan Ablage';

// Kategorien (Ordner) der Ablage. Die Stichworte steuern die automatische Zuordnung.
// Gewicht 3 = sehr typisch, 1 = schwacher Hinweis.
export const CATEGORIES = [
  { id: 'rechnung', label: 'Rechnungen', single: 'Rechnung', words: { rechnung: 3, rechnungsnummer: 3, 'rechnungsnr': 3, rechnungsdatum: 3, rechnungsbetrag: 3, 'zahlbar bis': 2, mwst: 2, ust: 1, umsatzsteuer: 2, nettobetrag: 2, bruttobetrag: 2, kundennummer: 1, zahlungsziel: 2 } },
  { id: 'kaufbeleg', label: 'Kaufbelege & Garantie', single: 'Kaufbeleg', words: { kassenbon: 3, quittung: 3, bon: 1, garantie: 2, kaufbeleg: 3, lieferschein: 3, bar: 1, 'ec-karte': 2, kartenzahlung: 2, filiale: 1 } },
  { id: 'vertrag', label: 'Verträge', single: 'Vertrag', words: { vertrag: 3, vereinbarung: 2, vertragsnummer: 3, laufzeit: 2, 'kündigung': 2, 'kündigungsfrist': 3, vertragsbeginn: 3, unterschrift: 1, auftragsbestätigung: 2 } },
  { id: 'versicherung', label: 'Versicherungen', single: 'Versicherung', words: { versicherung: 3, versicherungsschein: 3, police: 3, versicherungsnummer: 3, beitrag: 1, versicherungsnehmer: 3, schadennummer: 3, haftpflicht: 2, hausrat: 2 } },
  { id: 'bank', label: 'Bank & Finanzen', single: 'Bankdokument', words: { kontoauszug: 3, iban: 1, bic: 1, depot: 2, kredit: 2, darlehen: 2, sparkasse: 2, bank: 1, kontostand: 3, zinsen: 1, girokonto: 3, kreditkarte: 2 } },
  { id: 'steuer', label: 'Steuer', single: 'Steuerdokument', words: { finanzamt: 3, steuerbescheid: 3, steuernummer: 2, einkommensteuer: 3, 'steuer-id': 2, steueridentifikationsnummer: 3, lohnsteuer: 2, steuererklärung: 3, spendenbescheinigung: 3, zuwendungsbestätigung: 3 } },
  { id: 'gehalt', label: 'Lohn & Gehalt', single: 'Gehaltsabrechnung', words: { gehaltsabrechnung: 3, lohnabrechnung: 3, entgeltabrechnung: 3, brutto: 1, netto: 1, 'auszahlungsbetrag': 2, sozialversicherung: 2, arbeitgeber: 1, personalnummer: 2 } },
  { id: 'wohnen', label: 'Wohnen', single: 'Wohnen', words: { miete: 2, mietvertrag: 3, nebenkosten: 3, nebenkostenabrechnung: 3, vermieter: 2, mieter: 2, hausgeld: 3, wohnung: 1, strom: 1, gas: 1, heizkosten: 2, abschlag: 2, zählerstand: 2 } },
  { id: 'gesundheit', label: 'Gesundheit', single: 'Arztdokument', words: { arzt: 2, praxis: 2, krankenkasse: 3, rezept: 2, befund: 3, diagnose: 3, patient: 2, krankenhaus: 2, 'arbeitsunfähigkeit': 3, physiotherapie: 2, zahnarzt: 2 } },
  { id: 'behoerde', label: 'Behörden', single: 'Bescheid', words: { bescheid: 2, behörde: 2, amt: 1, stadt: 1, gemeinde: 1, landratsamt: 3, bürgeramt: 3, aktenzeichen: 2, rentenversicherung: 3, familienkasse: 3, jobcenter: 3, rundfunkbeitrag: 3 } },
  { id: 'fahrzeug', label: 'Fahrzeug', single: 'Fahrzeugdokument', words: { fahrzeug: 2, kfz: 2, kennzeichen: 2, tüv: 3, hauptuntersuchung: 3, werkstatt: 2, zulassung: 2, kilometerstand: 2, fahrgestellnummer: 3 } },
  { id: 'sonstiges', label: 'Sonstiges', single: 'Dokument', words: {} },
];

const CAT_MAP = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));
export const catById = (id) => CAT_MAP[id] || CAT_MAP.sonstiges;

export const FILTERS = [
  { id: 'dokument', label: 'Dokument' },
  { id: 'farbe', label: 'Farbe' },
  { id: 'grau', label: 'Graustufen' },
  { id: 'sw', label: 'Schwarz-Weiß' },
  { id: 'original', label: 'Original' },
];

// maxDim = längste Kante der Seitenbilder in Pixeln, q = JPEG-Qualität
export const QUALITY = {
  klein: { label: 'Klein (E-Mail)', maxDim: 1600, q: 0.68 },
  standard: { label: 'Standard', maxDim: 2200, q: 0.8 },
  hoch: { label: 'Hoch (Archiv)', maxDim: 2800, q: 0.9 },
};

export const SETTINGS_DEFAULTS = {
  ocr: true,
  filter: 'dokument',
  quality: 'standard',
  autoDetect: true,
  saveMode: 'shortcut', // shortcut | share | app
  shortcutName: 'Scan ablegen',
};
