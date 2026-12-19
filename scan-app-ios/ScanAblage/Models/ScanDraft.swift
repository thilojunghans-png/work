import UIKit

/// Ein gescanntes, analysiertes Dokument, das vor dem Speichern noch bearbeitet werden kann.
struct ScanDraft: Identifiable {
    let id = UUID()
    let pages: [UIImage]
    let texts: [PageText]

    var date: Date
    var dateWasDetected: Bool
    var sender: String
    var category: DocumentCategory
    var subject: String

    var fullText: String { texts.map(\.plainText).joined(separator: "\n\n") }

    /// Sicher genug für automatisches Speichern ohne Prüfung?
    var isConfident: Bool { dateWasDetected && category != .other && !sender.isEmpty }

    func fileName(using namer: FileNamer) -> String {
        namer.fileName(date: date, sender: sender, typeName: category.name,
                       folder: category.folder, subject: subject)
    }

    func folder(using namer: FileNamer) -> [String] {
        namer.folderPath(date: date, sender: sender, typeName: category.name,
                         folder: category.folder, subject: subject)
    }
}
