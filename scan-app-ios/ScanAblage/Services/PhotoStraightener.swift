import UIKit
import Vision
import CoreImage
import CoreImage.CIFilterBuiltins

/// Für Fotos aus der Mediathek: Dokument im Bild finden, entzerren und zuschneiden.
/// (Beim Scannen mit der Kamera erledigt VisionKit das automatisch.)
enum PhotoStraightener {
    private static let context = CIContext()

    static func straighten(_ image: UIImage) -> UIImage {
        guard let cgImage = image.cgImage else { return image }
        let orientation = CGImagePropertyOrientation(image.imageOrientation)
        let ciImage = CIImage(cgImage: cgImage).oriented(orientation)

        let request = VNDetectDocumentSegmentationRequest()
        let handler = VNImageRequestHandler(ciImage: ciImage, options: [:])
        guard (try? handler.perform([request])) != nil,
              let observation = request.results?.first,
              observation.confidence > 0.6 else { return image }

        let size = ciImage.extent.size
        func point(_ p: CGPoint) -> CGPoint { CGPoint(x: p.x * size.width, y: p.y * size.height) }

        let filter = CIFilter.perspectiveCorrection()
        filter.inputImage = ciImage
        filter.topLeft = point(observation.topLeft)
        filter.topRight = point(observation.topRight)
        filter.bottomLeft = point(observation.bottomLeft)
        filter.bottomRight = point(observation.bottomRight)

        guard let output = filter.outputImage,
              let result = context.createCGImage(output, from: output.extent) else { return image }
        return UIImage(cgImage: result)
    }
}
