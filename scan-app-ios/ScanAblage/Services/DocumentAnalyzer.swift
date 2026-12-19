import Foundation

/// Ergebnis der Inhaltsanalyse eines gescannten Dokuments.
struct DocumentAnalysis: Equatable {
    var date: Date?
    var sender: String?
    var category: DocumentCategory
    var subject: String?
}

/// Eine Dokumentart mit Zielordner und Schlüsselwörtern.
/// ANNAHME: Kategorien und Schlüsselwörter sind ein erster Vorschlag und
/// sollen später an Thilos eigene Ordnerstruktur angepasst werden.
struct DocumentCategory: Hashable, Identifiable, Codable {
    var id: String { name }
    let name: String          // erscheint im Dateinamen, z.B. "Rechnung"
    let folder: String        // Zielordner, z.B. "Rechnungen"
    let keywords: [String: Int] // Schlüsselwort (klein geschrieben) -> Gewicht

    static let other = DocumentCategory(name: "Dokument", folder: "Sonstiges", keywords: [:])

    static let all: [DocumentCategory] = [
        DocumentCategory(name: "Rechnung", folder: "Rechnungen", keywords: [
            "rechnung": 3, "rechnungsnummer": 4, "rechnungsdatum": 4, "rechnungs-nr": 4,
            "zahlbar bis": 3, "zahlungsziel": 3, "mwst": 2, "ust-idnr": 2, "umsatzsteuer": 1,
            "gesamtbetrag": 2, "nettobetrag": 2, "invoice": 3, "quittung": 3, "beleg": 1
        ]),
        DocumentCategory(name: "Vertrag", folder: "Verträge", keywords: [
            "vertrag": 3, "vertragsnummer": 4, "vertragsbeginn": 3, "laufzeit": 2,
            "kündigungsfrist": 3, "vereinbarung": 2, "auftragsbestätigung": 2
        ]),
        DocumentCategory(name: "Versicherung", folder: "Versicherungen", keywords: [
            "versicherung": 3, "versicherungsschein": 5, "police": 3, "versicherungsnummer": 4,
            "versicherungsnehmer": 4, "beitragsrechnung": 3, "schadennummer": 4
        ]),
        DocumentCategory(name: "Steuer", folder: "Steuern", keywords: [
            "finanzamt": 5, "steuerbescheid": 6, "einkommensteuer": 4, "steuernummer": 3,
            "steuer-id": 3, "identifikationsnummer": 2, "lohnsteuerbescheinigung": 6, "steuererklärung": 4
        ]),
        DocumentCategory(name: "Gehaltsabrechnung", folder: "Gehalt", keywords: [
            "gehaltsabrechnung": 6, "lohnabrechnung": 6, "entgeltabrechnung": 6, "verdienstabrechnung": 6,
            "brutto": 2, "netto": 1, "sozialversicherung": 2
        ]),
        DocumentCategory(name: "Bank", folder: "Bank", keywords: [
            "kontoauszug": 6, "depot": 3, "darlehen": 3, "kredit": 2, "sparkasse": 2,
            "volksbank": 2, "kontostand": 4, "saldo": 2, "iban": 1
        ]),
        DocumentCategory(name: "Gesundheit", folder: "Gesundheit", keywords: [
            "arztpraxis": 4, "praxis": 2, "krankenkasse": 3, "diagnose": 4, "befund": 4,
            "rezept": 3, "patient": 3, "behandlung": 2, "arztbrief": 5, "krankenhaus": 3, "klinik": 3
        ]),
        DocumentCategory(name: "Wohnen", folder: "Wohnen", keywords: [
            "miete": 3, "mietvertrag": 5, "vermieter": 3, "nebenkostenabrechnung": 6,
            "betriebskosten": 4, "hausverwaltung": 4, "stromrechnung": 4, "abschlag": 2, "zählerstand": 3
        ]),
        DocumentCategory(name: "Auto", folder: "Auto", keywords: [
            "kfz": 3, "fahrzeug": 2, "kennzeichen": 3, "zulassung": 3, "hauptuntersuchung": 4,
            "tüv": 3, "werkstatt": 2, "kfz-steuer": 4
        ]),
        DocumentCategory(name: "Behörde", folder: "Behörden", keywords: [
            "bescheid": 3, "aktenzeichen": 3, "bürgeramt": 4, "landratsamt": 4, "stadtverwaltung": 4,
            "rentenversicherung": 4, "agentur für arbeit": 4, "gemeinde": 2, "rundfunkbeitrag": 4
        ])
    ]
}

/// Leitet Datum, Absender, Dokumentart und Betreff aus erkanntem Text ab.
/// Läuft komplett auf dem Gerät, ohne Netzwerk.
struct DocumentAnalyzer {
    var categories: [DocumentCategory] = DocumentCategory.all
    var now: Date = Date()

    func analyze(lines rawLines: [String]) -> DocumentAnalysis {
        let lines = rawLines
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty }
        return DocumentAnalysis(
            date: bestDate(in: lines),
            sender: sender(in: lines),
            category: category(for: lines),
            subject: subject(in: lines)
        )
    }

    // MARK: - Kategorie

    func category(for lines: [String]) -> DocumentCategory {
        let full = lines.joined(separator: "\n").lowercased()
        let head = lines.prefix(20).joined(separator: "\n").lowercased()
        var best: (DocumentCategory, Int) = (.other, 0)
        for category in categories {
            var score = 0
            for (keyword, weight) in category.keywords {
                let count = occurrences(of: keyword, in: full)
                guard count > 0 else { continue }
                score += weight * min(count, 3)
                if head.contains(keyword) { score += weight } // Kopfbereich zählt doppelt
            }
            if score > best.1 { best = (category, score) }
        }
        return best.1 >= 3 ? best.0 : .other
    }

    private func occurrences(of needle: String, in haystack: String) -> Int {
        var count = 0
        var range = haystack.startIndex..<haystack.endIndex
        while let found = haystack.range(of: needle, range: range) {
            count += 1
            range = found.upperBound..<haystack.endIndex
        }
        return count
    }

    // MARK: - Datum

    static let months: [String: Int] = [
        "januar": 1, "jan": 1, "jänner": 1, "februar": 2, "feb": 2, "märz": 3, "maerz": 3, "mär": 3, "mrz": 3,
        "april": 4, "apr": 4, "mai": 5, "juni": 6, "jun": 6, "juli": 7, "jul": 7, "august": 8, "aug": 8,
        "september": 9, "sep": 9, "sept": 9, "oktober": 10, "okt": 10, "november": 11, "nov": 11,
        "dezember": 12, "dez": 12,
        "january": 1, "february": 2, "march": 3, "may": 5, "june": 6, "july": 7, "october": 10, "oct": 10, "december": 12, "dec": 12
    ]

    private static let numericDate = try! NSRegularExpression(
        pattern: #"(?<!\d)(\d{1,2})\s?[./]\s?(\d{1,2})\s?[./]\s?(\d{4}|\d{2})(?!\d)"#)
    private static let isoDate = try! NSRegularExpression(
        pattern: #"(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)"#)
    private static let textDate = try! NSRegularExpression(
        pattern: #"(?<!\d)(\d{1,2})\.?\s+([A-Za-zÄÖÜäöü]{3,9})\.?\s+(\d{4})(?!\d)"#)

    struct DateCandidate { let date: Date; let score: Int }

    func dateCandidates(in lines: [String]) -> [DateCandidate] {
        var result: [DateCandidate] = []
        for (index, line) in lines.enumerated() {
            let lower = line.lowercased()
            var lineScore = 0
            if lower.contains("datum") || lower.contains("date") { lineScore += 4 }
            if lower.range(of: #"(^|\s)(vom|den)\s"#, options: .regularExpression) != nil { lineScore += 2 }
            if index < 25 { lineScore += 1 }
            // Geburts-, Fälligkeits- und Zeitraumdaten sind selten das Dokumentdatum.
            if ["geb.", "geboren", "fällig", "zahlbar", "gültig", "bis ", "zeitraum", "leistungszeitraum", "lieferdatum"]
                .contains(where: lower.contains) { lineScore -= 4 }

            for date in dates(in: line) {
                var score = lineScore
                let days = date.timeIntervalSince(now) / 86_400
                if days > 30 { score -= 6 }                    // weit in der Zukunft
                if days < -365 * 40 { score -= 6 }             // sehr alt, eher Geburtsdatum
                result.append(DateCandidate(date: date, score: score))
            }
        }
        return result
    }

    func bestDate(in lines: [String]) -> Date? {
        let candidates = dateCandidates(in: lines)
        guard !candidates.isEmpty else { return nil }
        // Höchste Punktzahl gewinnt, bei Gleichstand das früheste Vorkommen.
        var best = candidates[0]
        for candidate in candidates.dropFirst() where candidate.score > best.score {
            best = candidate
        }
        return best.date
    }

    func dates(in line: String) -> [Date] {
        let ns = line as NSString
        let range = NSRange(location: 0, length: ns.length)
        var found: [(Int, Date)] = []

        for match in Self.numericDate.matches(in: line, range: range) {
            let d = Int(ns.substring(with: match.range(at: 1))) ?? 0
            let m = Int(ns.substring(with: match.range(at: 2))) ?? 0
            var y = Int(ns.substring(with: match.range(at: 3))) ?? 0
            if y < 100 { y += y > 50 ? 1900 : 2000 }
            if let date = makeDate(y, m, d) { found.append((match.range.location, date)) }
        }
        for match in Self.isoDate.matches(in: line, range: range) {
            let y = Int(ns.substring(with: match.range(at: 1))) ?? 0
            let m = Int(ns.substring(with: match.range(at: 2))) ?? 0
            let d = Int(ns.substring(with: match.range(at: 3))) ?? 0
            if let date = makeDate(y, m, d) { found.append((match.range.location, date)) }
        }
        for match in Self.textDate.matches(in: line, range: range) {
            let d = Int(ns.substring(with: match.range(at: 1))) ?? 0
            let monthName = ns.substring(with: match.range(at: 2)).lowercased()
            let y = Int(ns.substring(with: match.range(at: 3))) ?? 0
            if let m = Self.months[monthName], let date = makeDate(y, m, d) {
                found.append((match.range.location, date))
            }
        }
        return found.sorted { $0.0 < $1.0 }.map { $0.1 }
    }

    private func makeDate(_ y: Int, _ m: Int, _ d: Int) -> Date? {
        guard (1900...2100).contains(y), (1...12).contains(m), (1...31).contains(d) else { return nil }
        var components = DateComponents()
        components.year = y; components.month = m; components.day = d; components.hour = 12
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone.current
        guard let date = calendar.date(from: components),
              calendar.component(.day, from: date) == d else { return nil } // 31.02. aussortieren
        return date
    }

    // MARK: - Absender

    static let organizationMarkers = [
        " gmbh", " ag", " kg", " ohg", " gbr", " ug", " se", " e.v.", " mbh", " co.", " inc", " ltd",
        "versicherung", "bank", "sparkasse", "krankenkasse", "finanzamt", "stadtwerke", "stadt ",
        "praxis", "dr.", "kanzlei", "verwaltung", "amt ", "landratsamt", "rentenversicherung", "telekom"
    ]

    func sender(in lines: [String]) -> String? {
        let head = Array(lines.prefix(15))
        // 1. Zeile mit Rechtsform oder typischer Organisation im Kopfbereich
        for line in head {
            let segment = firstSegment(of: line)
            let lower = " " + segment.lowercased() + " "
            if Self.organizationMarkers.contains(where: lower.contains), isNameLike(segment) {
                return clean(segment)
            }
        }
        // 2. Erste namensähnliche Zeile
        for line in head.prefix(5) {
            let segment = firstSegment(of: line)
            if isNameLike(segment) { return clean(segment) }
        }
        return nil
    }

    /// Absenderzeilen sehen oft so aus: "Firma GmbH · Straße 1 · 12345 Ort".
    private func firstSegment(of line: String) -> String {
        let separators = CharacterSet(charactersIn: "·•|,–")
        let parts = line.components(separatedBy: separators)
        return (parts.first ?? line).trimmingCharacters(in: .whitespaces)
    }

    private func isNameLike(_ text: String) -> Bool {
        guard text.count >= 3, text.count <= 60 else { return false }
        let letters = text.unicodeScalars.filter { CharacterSet.letters.contains($0) }.count
        let digits = text.unicodeScalars.filter { CharacterSet.decimalDigits.contains($0) }.count
        let lower = text.lowercased()
        let blocked = ["seite", "page", "telefon", "tel.", "fax", "e-mail", "www.", "http", "postfach",
                       "herr", "frau", "rechnung", "datum", "betreff", "kundennummer", "iban"]
        if blocked.contains(where: lower.hasPrefix) { return false }
        return letters >= 3 && digits * 3 < letters
    }

    private func clean(_ text: String) -> String {
        text.replacingOccurrences(of: #"\s+"#, with: " ", options: .regularExpression)
            .trimmingCharacters(in: CharacterSet(charactersIn: " .:-"))
    }

    // MARK: - Betreff

    func subject(in lines: [String]) -> String? {
        for line in lines.prefix(40) {
            let lower = line.lowercased()
            for prefix in ["betreff:", "betr.:", "betreff", "betr.", "betrifft:"] where lower.hasPrefix(prefix) {
                let rest = String(line.dropFirst(prefix.count)).trimmingCharacters(in: .whitespaces.union(.punctuationCharacters))
                if rest.count >= 3 { return String(rest.prefix(60)) }
            }
        }
        return nil
    }
}
