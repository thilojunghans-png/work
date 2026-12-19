import Foundation

/// Baut Dateiname und Zielordner aus Vorlagen.
///
/// Platzhalter: {datum} 2024-03-12, {jahr} 2024, {monat} 03, {absender}, {typ}, {kategorie}, {betreff}
/// Dateiname wie in Thilos Mac-Ablage (v0.2.17): JJJJ-MM-TT_Firma_Betreff.
/// Ist kein Betreff erkannt, steht dort die Dokumentart (z.B. "Rechnung").
/// ANNAHME (bitte bestätigen): Ordner "{kategorie}/{jahr}".
struct FileNamer {
    static let defaultNameTemplate = "{datum}_{absender}_{betreff}"
    static let defaultFolderTemplate = "{kategorie}/{jahr}"

    var nameTemplate: String = defaultNameTemplate
    var folderTemplate: String = defaultFolderTemplate

    func fileName(date: Date, sender: String, typeName: String, folder: String, subject: String) -> String {
        var name = fill(nameTemplate, date: date, sender: shortSender(sender), typeName: typeName,
                        folder: folder, subject: subject)
        name = sanitize(name)
            .replacingOccurrences(of: #"_{2,}"#, with: "_", options: .regularExpression)
            .trimmingCharacters(in: CharacterSet(charactersIn: "_- "))
        if name.isEmpty { name = "Scan" }
        return String(name.prefix(100)) + ".pdf"
    }

    /// Relativer Ordnerpfad, z.B. "Rechnungen/2024".
    func folderPath(date: Date, sender: String, typeName: String, folder: String, subject: String) -> [String] {
        let path = fill(folderTemplate, date: date, sender: shortSender(sender), typeName: typeName,
                        folder: folder, subject: subject)
        return path.split(separator: "/")
            .map { sanitize(String($0)).trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty }
    }

    private func fill(_ template: String, date: Date, sender: String, typeName: String,
                      folder: String, subject: String) -> String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = .current
        let c = calendar.dateComponents([.year, .month, .day], from: date)
        let year = String(format: "%04d", c.year ?? 0)
        let month = String(format: "%02d", c.month ?? 0)
        let day = String(format: "%02d", c.day ?? 0)
        let replacements: [String: String] = [
            "{datum}": "\(year)-\(month)-\(day)",
            "{jahr}": year,
            "{monat}": month,
            "{absender}": sender,
            "{typ}": typeName,
            "{kategorie}": folder,
            "{betreff}": subject.isEmpty ? typeName : String(subject.prefix(50))
        ]
        var result = template
        for (key, value) in replacements { result = result.replacingOccurrences(of: key, with: value) }
        return result
    }

    /// "Vodafone GmbH" -> "Vodafone", damit Dateinamen kurz bleiben.
    func shortSender(_ sender: String) -> String {
        var s = sender
        let suffixes = [" GmbH & Co. KG", " GmbH & Co KG", " GmbH", " gGmbH", " mbH", " AG", " KG", " OHG",
                        " GbR", " UG (haftungsbeschränkt)", " UG", " SE", " e.V.", " e. V.", " Inc.", " Ltd."]
        for suffix in suffixes where s.hasSuffix(suffix) {
            s = String(s.dropLast(suffix.count))
            break
        }
        return String(s.trimmingCharacters(in: .whitespaces).prefix(40))
    }

    func sanitize(_ text: String) -> String {
        let forbidden = CharacterSet(charactersIn: "/\\:?*\"<>|\n\r\t")
        return text.components(separatedBy: forbidden).joined(separator: " ")
            .replacingOccurrences(of: #"\s+"#, with: " ", options: .regularExpression)
            .trimmingCharacters(in: .whitespaces)
    }
}
