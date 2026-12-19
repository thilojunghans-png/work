import SwiftUI
import PhotosUI

struct ContentView: View {
    @EnvironmentObject private var storage: StorageManager
    @EnvironmentObject private var model: AppModel

    @State private var showScanner = false
    @State private var showSettings = false
    @State private var photoItems: [PhotosPickerItem] = []

    var body: some View {
        NavigationStack {
            List {
                Section {
                    targetFolderRow
                }

                Section {
                    Button {
                        showScanner = true
                    } label: {
                        Label("Dokument scannen", systemImage: "doc.viewfinder")
                            .font(.title3.weight(.semibold))
                            .frame(maxWidth: .infinity, minHeight: 64)
                    }
                    .buttonStyle(.borderedProminent)
                    .disabled(!DocumentScannerView.isSupported)
                    .listRowInsets(EdgeInsets())
                    .listRowBackground(Color.clear)

                    if !DocumentScannerView.isSupported {
                        Text("Die Kamera ist hier nicht verfügbar (z.B. im Simulator). Du kannst Fotos importieren.")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }

                    PhotosPicker(selection: $photoItems, matching: .images) {
                        Label("Fotos importieren", systemImage: "photo.on.rectangle")
                    }
                }

                Section("Zuletzt abgelegt") {
                    if model.recent.isEmpty {
                        Text("Noch nichts abgelegt.")
                            .foregroundStyle(.secondary)
                    }
                    ForEach(model.recent) { file in
                        VStack(alignment: .leading, spacing: 2) {
                            Text(file.fileName).font(.subheadline.weight(.medium))
                            Text("\(file.location)/\(file.relativePath)")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }
                    }
                }
            }
            .navigationTitle("Scan & Ablage")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { showSettings = true } label: { Image(systemName: "gearshape") }
                }
            }
            .overlay {
                if model.isProcessing {
                    ProgressView("Text wird erkannt …")
                        .padding(24)
                        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 16))
                }
            }
            .safeAreaInset(edge: .bottom) {
                if let banner = model.banner {
                    Text(banner)
                        .font(.footnote)
                        .padding(12)
                        .frame(maxWidth: .infinity)
                        .background(.thinMaterial)
                        .onTapGesture { model.banner = nil }
                        .task(id: banner) {
                            try? await Task.sleep(nanoseconds: 4_000_000_000)
                            if model.banner == banner { model.banner = nil }
                        }
                }
            }
            .fullScreenCover(isPresented: $showScanner) {
                DocumentScannerView { pages in
                    showScanner = false
                    Task { await model.process(pages: pages, storage: storage) }
                } onCancel: {
                    showScanner = false
                }
                .ignoresSafeArea()
            }
            .sheet(item: $model.draft) { draft in
                ReviewView(draft: draft) {
                    // "Speichern & weiter scannen": kurz warten, bis das Blatt zu ist.
                    Task {
                        try? await Task.sleep(nanoseconds: 600_000_000)
                        showScanner = DocumentScannerView.isSupported
                    }
                }
            }
            .sheet(isPresented: $showSettings) {
                SettingsView()
            }
            .onChange(of: photoItems) { _, items in
                guard !items.isEmpty else { return }
                Task {
                    var pages: [UIImage] = []
                    for item in items {
                        if let data = try? await item.loadTransferable(type: Data.self),
                           let image = UIImage(data: data) {
                            pages.append(PhotoStraightener.straighten(image))
                        }
                    }
                    photoItems = []
                    await model.process(pages: pages, storage: storage)
                }
            }
        }
    }

    @ViewBuilder
    private var targetFolderRow: some View {
        Button { showSettings = true } label: {
            HStack {
                Image(systemName: storage.targetFolderName == nil ? "exclamationmark.icloud" : "icloud")
                    .foregroundStyle(storage.targetFolderName == nil ? .orange : .accentColor)
                VStack(alignment: .leading) {
                    Text("Ablageort").font(.caption).foregroundStyle(.secondary)
                    Text(storage.targetFolderName ?? "Noch kein iCloud-Ordner gewählt")
                        .foregroundStyle(.primary)
                }
            }
        }
    }
}
