import SwiftUI
import UniformTypeIdentifiers

struct SettingsView: View {
    @EnvironmentObject private var storage: StorageManager
    @Environment(\.dismiss) private var dismiss

    @AppStorage("nameTemplate") private var nameTemplate = FileNamer.defaultNameTemplate
    @AppStorage("folderTemplate") private var folderTemplate = FileNamer.defaultFolderTemplate
    @AppStorage("autoSave") private var autoSave = false

    @State private var showFolderPicker = false
    @State private var errorText: String?

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Button {
                        showFolderPicker = true
                    } label: {
                        LabeledContent("Ordner", value: storage.targetFolderName ?? "Nicht gewählt")
                    }
                    if storage.targetFolderName != nil {
                        Button("Zurücksetzen (auf iPhone speichern)", role: .destructive) {
                            storage.clearTargetFolder()
                        }
                    }
                    if let errorText {
                        Text(errorText).font(.caption).foregroundStyle(.red)
                    }
                } header: {
                    Text("Ablageort")
                } footer: {
                    Text("Wähle einmal einen Ordner in iCloud Drive, z.B. \"Dokumente/Ablage\". Unterordner legt die App selbst an.")
                }

                Section {
                    TextField("Dateiname", text: $nameTemplate)
                        .autocorrectionDisabled()
                        .textInputAutocapitalization(.never)
                    TextField("Ordner", text: $folderTemplate)
                        .autocorrectionDisabled()
                        .textInputAutocapitalization(.never)
                    Button("Standard wiederherstellen") {
                        nameTemplate = FileNamer.defaultNameTemplate
                        folderTemplate = FileNamer.defaultFolderTemplate
                    }
                } header: {
                    Text("Namensschema")
                } footer: {
                    Text("Platzhalter: {datum} {jahr} {monat} {absender} {typ} {kategorie} {betreff}. Unterordner mit /, z.B. {kategorie}/{jahr}.")
                }

                Section {
                    Toggle("Automatisch ablegen", isOn: $autoSave)
                } footer: {
                    Text("Wenn Datum, Absender und Art sicher erkannt wurden, wird ohne Prüfschritt gespeichert. Sonst erscheint die Prüfansicht.")
                }

                Section("Kategorien und Ordner") {
                    ForEach(DocumentCategory.all + [.other]) { category in
                        LabeledContent(category.name, value: category.folder)
                    }
                }
            }
            .navigationTitle("Einstellungen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Fertig") { dismiss() }
                }
            }
            .fileImporter(isPresented: $showFolderPicker, allowedContentTypes: [.folder]) { result in
                switch result {
                case .success(let url):
                    do {
                        try storage.setTargetFolder(url)
                        errorText = nil
                    } catch {
                        errorText = "Ordner konnte nicht gespeichert werden: \(error.localizedDescription)"
                    }
                case .failure(let error):
                    errorText = error.localizedDescription
                }
            }
        }
    }
}
