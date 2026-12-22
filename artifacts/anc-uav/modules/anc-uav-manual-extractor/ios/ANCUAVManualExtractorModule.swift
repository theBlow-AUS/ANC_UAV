import ExpoModulesCore
import PDFKit
import UIKit
import Vision

public class ANCUAVManualExtractorModule: Module {
  private let maxFileBytes = 30 * 1024 * 1024
  private let documentCacheLock = NSLock()
  private var documentCache: [String: PDFDocument] = [:]

  public func definition() -> ModuleDefinition {
    Name("ANCUAVManualExtractor")

    AsyncFunction("getPdfPageCount") { (fileUri: String) throws -> Int in
      let document = try self.openPdf(fileUri)
      guard document.pageCount > 0 else {
        throw self.makeError("This PDF contains no readable pages.")
      }
      return document.pageCount
    }

    AsyncFunction("closePdf") { (fileUri: String) in
      self.documentCacheLock.lock()
      self.documentCache.removeValue(forKey: fileUri)
      self.documentCacheLock.unlock()
    }

    AsyncFunction("extractPdfPage") { (fileUri: String, pageNumber: Int) throws -> [String: Any] in
      let document = try self.openPdf(fileUri)
      guard pageNumber >= 1, pageNumber <= document.pageCount,
            let page = document.page(at: pageNumber - 1) else {
        throw self.makeError("The requested PDF page is not available.")
      }

      let embeddedText = (page.string ?? "")
        .replacingOccurrences(of: "\u{0}", with: "")
        .trimmingCharacters(in: .whitespacesAndNewlines)

      if embeddedText.count >= 32 {
        return ["pageNumber": pageNumber, "method": "embedded-text", "text": embeddedText]
      }

      let recognizedText = try self.recognizeText(on: page)
      if !recognizedText.isEmpty && recognizedText.count > embeddedText.count {
        return ["pageNumber": pageNumber, "method": "vision-ocr", "text": recognizedText]
      }
      if !embeddedText.isEmpty {
        return ["pageNumber": pageNumber, "method": "embedded-text", "text": embeddedText]
      }
      if !recognizedText.isEmpty {
        return ["pageNumber": pageNumber, "method": "vision-ocr", "text": recognizedText]
      }
      return ["pageNumber": pageNumber, "method": "empty", "text": ""]
    }
  }

  private func openPdf(_ fileUri: String) throws -> PDFDocument {
    documentCacheLock.lock()
    if let cached = documentCache[fileUri] {
      documentCacheLock.unlock()
      return cached
    }
    documentCacheLock.unlock()

    guard let url = URL(string: fileUri), url.isFileURL else {
      throw makeError("The local PDF path is invalid.")
    }

    do {
      let attributes = try FileManager.default.attributesOfItem(atPath: url.path)
      if let fileSize = attributes[.size] as? NSNumber, fileSize.intValue > maxFileBytes {
        throw makeError("This PDF is larger than the 30 MB local processing limit.")
      }
    } catch let exception as NSError where exception.domain == "ANCUAVManualExtractor" {
      throw exception
    } catch {
      throw makeError("The local PDF file could not be opened.")
    }

    guard let document = PDFDocument(url: url) else {
      throw makeError("This PDF is malformed or could not be read.")
    }
    guard !document.isLocked else {
      throw makeError("Password-protected PDFs are not supported.")
    }

    documentCacheLock.lock()
    let cached = documentCache[fileUri] ?? document
    documentCache[fileUri] = cached
    documentCacheLock.unlock()
    return cached
  }

  private func recognizeText(on page: PDFPage) throws -> String {
    let pageBounds = page.bounds(for: .cropBox)
    guard pageBounds.width > 0, pageBounds.height > 0 else {
      return ""
    }

    let maxPixelDimension: CGFloat = 2_000
    let scale = min(2.0, maxPixelDimension / max(pageBounds.width, pageBounds.height))
    let imageSize = CGSize(
      width: max(1, pageBounds.width * scale),
      height: max(1, pageBounds.height * scale)
    )
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    format.opaque = true
    let renderer = UIGraphicsImageRenderer(size: imageSize, format: format)
    let image = renderer.image { context in
      UIColor.white.setFill()
      context.cgContext.setFillColor(UIColor.white.cgColor)
      context.cgContext.fill(CGRect(origin: .zero, size: imageSize))
      context.cgContext.saveGState()
      context.cgContext.translateBy(x: 0, y: imageSize.height)
      context.cgContext.scaleBy(x: scale, y: -scale)
      context.cgContext.translateBy(x: -pageBounds.origin.x, y: -pageBounds.origin.y)
      page.draw(with: .cropBox, to: context.cgContext)
      context.cgContext.restoreGState()
    }

    guard let cgImage = image.cgImage else {
      throw makeError("A scanned PDF page could not be rendered for local text recognition.")
    }

    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = false
    try VNImageRequestHandler(cgImage: cgImage, options: [:]).perform([request])

    let observations = (request.results ?? []).sorted { left, right in
      let verticalDifference = abs(left.boundingBox.midY - right.boundingBox.midY)
      if verticalDifference > 0.025 {
        return left.boundingBox.midY > right.boundingBox.midY
      }
      return left.boundingBox.minX < right.boundingBox.minX
    }

    return observations
      .compactMap { $0.topCandidates(1).first?.string }
      .joined(separator: "\n")
      .trimmingCharacters(in: .whitespacesAndNewlines)
  }

  private func makeError(_ message: String) -> NSError {
    NSError(
      domain: "ANCUAVManualExtractor",
      code: 1,
      userInfo: [NSLocalizedDescriptionKey: message]
    )
  }
}
