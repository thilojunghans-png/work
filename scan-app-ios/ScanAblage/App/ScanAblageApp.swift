import SwiftUI

@main
struct ScanAblageApp: App {
    @StateObject private var storage = StorageManager()
    @StateObject private var model = AppModel()

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(storage)
                .environmentObject(model)
        }
    }
}
