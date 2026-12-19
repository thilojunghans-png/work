import UIKit
import Vision

/// Eine erkannte Textzeile mit Position (normiert 0...1, Ursprung unten links wie bei Vision).
struct RecognizedLine {
    let text: String
    let boundingBox: CGRect
}

struct PageText {
    let lines: [RecognizedLine]
    var plainText: String { lines.map(\.text).joined(separator: "\n") }
}

/// OCR mit Apples Vision Framework, komplett auf dem Gerät.
enum TextRecognizer {
    static func recognize(pages: [UIImage]) async -> [PageText] {
        await withTaskGroup(of: (Int, PageText).self) { group in
            for (index, image) in pages.enumerated() {
                group.addTask { (index, recognize(image: image)) }
            }
            var result = [PageText?](repeating: nil, count: pages.count)
            for await (index, text) in group { result[index] = text }
            return result.map { $0 ?? PageText(lines: []) }
        }
    }

    static func recognize(image: UIImage) -> PageText {
        guard let cgImage = image.cgImage else { return PageText(lines: []) }
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.usesLanguageCorrection = true
        request.recognitionLanguages = ["de-DE", "en-US"]
        if #available(iOS 16.0, *) { request.automaticallyDetectsLanguage = true }

        let handler = VNImageRequestHandler(cgImage: cgImage,
                                            orientation: CGImagePropertyOrientation(image.imageOrientation))
        do {
            try handler.perform([request])
        } catch {
            return PageText(lines: [])
        }
        let observations = request.results ?? []
        let lines = observations.compactMap { observation -> RecognizedLine? in
            guard let candidate = observation.topCandidates(1).first else { return nil }
            return RecognizedLine(text: candidate.string, boundingBox: observation.boundingBox)
        }
        // Lesereihenfolge: von oben nach unten, dann links nach rechts.
        .sorted { lhs, rhs in
            if abs(lhs.boundingBox.midY - rhs.boundingBox.midY) > 0.01 {
                return lhs.boundingBox.midY > rhs.boundingBox.midY
            }
            return lhs.boundingBox.minX < rhs.boundingBox.minX
        }
        return PageText(lines: lines)
    }
}

extension CGImagePropertyOrientation {
    init(_ orientation: UIImage.Orientation) {
        switch orientation {
        case .up: self = .up
        case .down: self = .down
        case .left: self = .left
        case .right: self = .right
        case .upMirrored: self = .upMirrored
        case .downMirrored: self = .downMirrored
        case .leftMirrored: self = .leftMirrored
        case .rightMirrored: self = .rightMirrored
        @unknown default: self = .up
        }
    }
}
