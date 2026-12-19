import SwiftUI

/// Vorschlag prüfen und bei Bedarf anpassen, dann ablegen.
struct ReviewView: View {
    @EnvironmentObject private var storage: StorageManager
    @EnvironmentObject private var model: AppModel
    @Environment(\.dismiss) private var dismiss

    @State var draft: ScanDraft
    var onSaveAndContinue: () -> Void

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 12) {
                            ForEach(Array(draft.pages.enumerated()), id: \.offset) { _, page in
                                Image(uiImage: page)
                                    .resizable()
                                    .scaledToFit()
                                    .frame(height: 180)
                                    .clipShape(RoundedRectangle(cornerRadius: 6))
                                    .shadow(radius: 2)
                            }
                        }
                        .padding(.vertical, 4)
                    }
                    Text("\(draft.pages.count) Seite(n)")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }

                Section("Erkannt") {
                    DatePicker("Datum", selection: $draft.date, displayedComponents: .date)
                        .environment(\.locale, Locale(identifier: "de_DE"))
                    if !draft.dateWasDetected {
                        Label("Kein Datum gefunden, heute eingesetzt", systemImage: "exclamationmark.triangle")
                            .font(.caption)
                            .foregroundStyle(.orange)
                    }
                    TextField("Absender", text: $draft.sender)
                    Picker("Art", selection: $draft.category) {
                        ForEach(DocumentCategory.all + [.other]) { category in
                            Text(category.name).tag(category)
                        }
                    }
                    TextField("Betreff (optional)", text: $draft.subject)
                }

                Section("Wird gespeichert als") {
                    LabeledContent("Ordner", value: (draft.folder(using: model.namer)).joined(separator: " / "))
                    Text(draft.fileName(using: model.namer))
                        .font(.callout.monospaced())
                        .textSelection(.enabled)
                    LabeledContent("Ablageort", value: storage.targetFolderName ?? "Auf meinem iPhone")
                }

                Section {
                    DisclosureGroup("Erkannter Text") {
                        Text(draft.fullText.isEmpty ? "Kein Text erkannt." : draft.fullText)
                            .font(.caption)
                            .textSelection(.enabled)
                    }
                }
            }
            .navigationTitle("Prüfen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Verwerfen", role: .destructive) { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Speichern") { model.save(draft, storage: storage) }
                }
                ToolbarItem(placement: .bottomBar) {
                    Button {
                        model.save(draft, storage: storage)
                        onSaveAndContinue()
                    } label: {
                        Label("Speichern & nächstes scannen", systemImage: "arrow.forward.circle")
                    }
                }
            }
        }
        .interactiveDismissDisabled()
    }
}
