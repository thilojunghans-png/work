import UIKit

/// Erzeugt ein durchsuchbares PDF: Scan als Bild, darüber unsichtbarer OCR-Text.
/// So findet Spotlight bzw. die Dateien-App das Dokument auch über seinen Inhalt.
enum PDFBuilder {
    /// Seitenbreite in Punkt (A4 = 595 pt). Die Höhe folgt dem Seitenverhältnis des Scans.
    static let pageWidth: CGFloat = 595

    static func makePDF(pages: [UIImage], texts: [PageText], title: String, keywords: [String]) -> Data {
        let format = UIGraphicsPDFRendererFormat()
        format.documentInfo = [
            kCGPDFContextTitle as String: title,
            kCGPDFContextCreator as String: "ScanAblage",
            kCGPDFContextKeywords as String: keywords.joined(separator: ", ")
        ]
        let firstSize = pageSize(for: pages.first)
        let renderer = UIGraphicsPDFRenderer(bounds: CGRect(origin: .zero, size: firstSize), format: format)

        return renderer.pdfData { context in
            for (index, original) in pages.enumerated() {
                let size = pageSize(for: original)
                let bounds = CGRect(origin: .zero, size: size)
                context.beginPage(withBounds: bounds, pageInfo: [:])

                // JPEG-Kompression hält die Dateien klein (ca. 200 bis 500 KB pro Seite).
                let image = compressed(original)
                image.draw(in: bounds)

                if index < texts.count {
                    drawInvisibleText(texts[index], in: bounds, context: context.cgContext)
                }
            }
        }
    }

    private static func pageSize(for image: UIImage?) -> CGSize {
        guard let image, image.size.width > 0 else { return CGSize(width: 595, height: 842) }
        return CGSize(width: pageWidth, height: pageWidth * image.size.height / image.size.width)
    }

    private static func compressed(_ image: UIImage) -> UIImage {
        // Auf max. ~2000 px lange Kante verkleinern, dann JPEG.
        let maxSide: CGFloat = 2000
        let longest = max(image.size.width * image.scale, image.size.height * image.scale)
        var working = image
        if longest > maxSide {
            let factor = maxSide / longest
            let newSize = CGSize(width: image.size.width * image.scale * factor,
                                 height: image.size.height * image.scale * factor)
            let format = UIGraphicsImageRendererFormat()
            format.scale = 1
            working = UIGraphicsImageRenderer(size: newSize, format: format).image { _ in
                image.draw(in: CGRect(origin: .zero, size: newSize))
            }
        }
        if let data = working.jpegData(compressionQuality: 0.7), let jpeg = UIImage(data: data) {
            return jpeg
        }
        return working
    }

    private static func drawInvisibleText(_ page: PageText, in bounds: CGRect, context: CGContext) {
        for line in page.lines {
            // Vision: Ursprung unten links, normiert. PDF-Renderer (UIKit): Ursprung oben links.
            let box = line.boundingBox
            let rect = CGRect(x: box.minX * bounds.width,
                              y: (1 - box.maxY) * bounds.height,
                              width: box.width * bounds.width,
                              height: box.height * bounds.height)
            guard rect.width > 1, rect.height > 1 else { continue }

            let fontSize = rect.height * 0.85
            let attributes: [NSAttributedString.Key: Any] = [
                .font: UIFont.systemFont(ofSize: fontSize),
                .foregroundColor: UIColor.clear
            ]
            let string = NSAttributedString(string: line.text, attributes: attributes)
            let textWidth = string.size().width
            guard textWidth > 0 else { continue }

            context.saveGState()
            context.translateBy(x: rect.minX, y: rect.minY)
            context.scaleBy(x: rect.width / textWidth, y: 1)
            string.draw(at: .zero)
            context.restoreGState()
        }
    }
}
