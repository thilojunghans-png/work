import SwiftUI

@MainActor
final class AppModel: ObservableObject {
    @Published var isProcessing = false
    @Published var draft: ScanDraft?
    @Published var banner: String?
    @Published private(set) var recent: [StorageManager.SavedFile] = []

    @AppStorage("nameTemplate") var nameTemplate = FileNamer.defaultNameTemplate
    @AppStorage("folderTemplate") var folderTemplate = FileNamer.defaultFolderTemplate
    @AppStorage("autoSave") var autoSave = false

    private let recentKey = "recentFiles"

    var namer: FileNamer { FileNamer(nameTemplate: nameTemplate, folderTemplate: folderTemplate) }

    init() {
        if let data = UserDefaults.standard.data(forKey: recentKey),
           let files = try? JSONDecoder().decode([StorageManager.SavedFile].self, from: data) {
            recent = files
        }
    }

    /// Scan fertig: OCR, Analyse, dann Prüfen oder direkt speichern.
    func process(pages: [UIImage], storage: StorageManager) async {
        guard !pages.isEmpty else { return }
        isProcessing = true
        defer { isProcessing = false }

        let texts = await TextRecognizer.recognize(pages: pages)
        let lines = texts.flatMap { $0.lines.map(\.text) }
        let analysis = DocumentAnalyzer().analyze(lines: lines)

        let newDraft = ScanDraft(pages: pages,
                                 texts: texts,
                                 date: analysis.date ?? Date(),
                                 dateWasDetected: analysis.date != nil,
                                 sender: analysis.sender ?? "",
                                 category: analysis.category,
                                 subject: analysis.subject ?? "")

        if autoSave && newDraft.isConfident {
            save(newDraft, storage: storage)
        } else {
            draft = newDraft
        }
    }

    func save(_ draft: ScanDraft, storage: StorageManager) {
        let namer = self.namer
        let fileName = draft.fileName(using: namer)
        let folder = draft.folder(using: namer)
        let pdf = PDFBuilder.makePDF(pages: draft.pages,
                                     texts: draft.texts,
                                     title: (fileName as NSString).deletingPathExtension,
                                     keywords: [draft.category.name, draft.sender].filter { !$0.isEmpty })
        do {
            let saved = try storage.save(pdf: pdf, fileName: fileName, folder: folder, documentDate: draft.date)
            recent.insert(saved, at: 0)
            recent = Array(recent.prefix(30))
            if let data = try? JSONEncoder().encode(recent) {
                UserDefaults.standard.set(data, forKey: recentKey)
            }
            banner = "Gespeichert: \(saved.relativePath)"
            self.draft = nil
        } catch {
            banner = "Speichern fehlgeschlagen: \(error.localizedDescription)"
        }
    }
}
