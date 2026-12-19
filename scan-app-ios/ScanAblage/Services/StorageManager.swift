import Foundation

/// Speichert PDFs in einem vom Nutzer gewählten Ordner (z.B. in iCloud Drive).
///
/// Warum ein gewählter Ordner statt eines eigenen iCloud-Containers?
/// Für einen App-eigenen iCloud-Container braucht man ein kostenpflichtiges Apple-Developer-Konto.
/// Ein einmal ausgewählter Ordner in iCloud Drive funktioniert auch mit einer kostenlosen Apple-ID
/// und Thilo bestimmt selbst, wo die Ablage liegt (z.B. "iCloud Drive/Dokumente/Ablage").
/// Ohne gewählten Ordner landet alles in "Auf meinem iPhone/ScanAblage".
final class StorageManager: ObservableObject {
    static let bookmarkKey = "targetFolderBookmark"

    @Published private(set) var targetFolderName: String?

    init() {
        targetFolderName = resolveTargetFolder()?.lastPathComponent
    }

    // MARK: Zielordner

    func setTargetFolder(_ url: URL) throws {
        let accessing = url.startAccessingSecurityScopedResource()
        defer { if accessing { url.stopAccessingSecurityScopedResource() } }
        let bookmark = try url.bookmarkData(options: .minimalBookmark,
                                            includingResourceValuesForKeys: nil,
                                            relativeTo: nil)
        UserDefaults.standard.set(bookmark, forKey: Self.bookmarkKey)
        targetFolderName = url.lastPathComponent
    }

    func clearTargetFolder() {
        UserDefaults.standard.removeObject(forKey: Self.bookmarkKey)
        targetFolderName = nil
    }

    private func resolveTargetFolder() -> URL? {
        guard let data = UserDefaults.standard.data(forKey: Self.bookmarkKey) else { return nil }
        var stale = false
        guard let url = try? URL(resolvingBookmarkData: data, options: [], relativeTo: nil,
                                 bookmarkDataIsStale: &stale) else { return nil }
        if stale { try? setTargetFolder(url) }
        return url
    }

    private var localDocuments: URL {
        FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
    }

    // MARK: Speichern

    struct SavedFile: Codable, Identifiable, Hashable {
        var id: String { relativePath + savedAt.description }
        let fileName: String
        let relativePath: String
        let savedAt: Date
        let location: String
    }

    /// Schreibt das PDF nach <Ziel>/<folder...>/<fileName>. Vorhandene Dateien werden nie überschrieben.
    func save(pdf: Data, fileName: String, folder: [String], documentDate: Date) throws -> SavedFile {
        let base: URL
        let location: String
        var accessing = false
        if let target = resolveTargetFolder() {
            accessing = target.startAccessingSecurityScopedResource()
            base = target
            location = target.lastPathComponent
        } else {
            base = localDocuments
            location = "Auf meinem iPhone"
        }
        defer { if accessing { base.stopAccessingSecurityScopedResource() } }

        var directory = base
        for component in folder { directory.appendPathComponent(component, isDirectory: true) }

        var coordinationError: NSError?
        var writeError: Error?
        var finalURL = directory.appendingPathComponent(fileName)

        NSFileCoordinator().coordinate(writingItemAt: base, options: [], error: &coordinationError) { _ in
            do {
                try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
                finalURL = uniqueURL(for: fileName, in: directory)
                try pdf.write(to: finalURL, options: .atomic)
                // Erstellungsdatum = Dokumentdatum, damit "nach Datum sortieren" sinnvoll ist.
                try? FileManager.default.setAttributes([.creationDate: documentDate], ofItemAtPath: finalURL.path)
            } catch {
                writeError = error
            }
        }
        if let error = coordinationError ?? writeError { throw error }

        return SavedFile(fileName: finalURL.lastPathComponent,
                         relativePath: (folder + [finalURL.lastPathComponent]).joined(separator: "/"),
                         savedAt: Date(),
                         location: location)
    }

    private func uniqueURL(for fileName: String, in directory: URL) -> URL {
        let fm = FileManager.default
        var candidate = directory.appendingPathComponent(fileName)
        let stem = (fileName as NSString).deletingPathExtension
        let ext = (fileName as NSString).pathExtension
        var counter = 2
        while fm.fileExists(atPath: candidate.path) {
            candidate = directory.appendingPathComponent("\(stem) (\(counter)).\(ext)")
            counter += 1
        }
        return candidate
    }
}
