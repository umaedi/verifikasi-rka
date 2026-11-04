import Foundation
import Vision
import CoreGraphics

let args = CommandLine.arguments
guard args.count >= 2 else { print("usage: ocr <pdf> [page]"); exit(1) }

let url = URL(fileURLWithPath: args[1])
guard let doc = CGPDFDocument(url as CFURL) else { print("cannot open pdf"); exit(1) }

let pageNo = args.count >= 3 ? Int(args[2]) ?? 1 : 1
guard let page = doc.page(at: pageNo) else { print("no page"); exit(1) }

let rect = page.getBoxRect(.mediaBox)
let scale: CGFloat = 3.0
let w = Int(rect.width * scale)
let h = Int(rect.height * scale)

let cs = CGColorSpaceCreateDeviceRGB()
guard let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: cs, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { exit(1) }
ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
ctx.fill(CGRect(x: 0, y: 0, width: w, height: h))
ctx.scaleBy(x: scale, y: scale)
ctx.drawPDFPage(page)

guard let img = ctx.makeImage() else { exit(1) }

let req = VNRecognizeTextRequest()
req.recognitionLevel = .accurate
req.recognitionLanguages = ["id-ID", "en-US"]
req.usesLanguageCorrection = true

let handler = VNImageRequestHandler(cgImage: img, options: [:])
do {
    try handler.perform([req])
    guard let obs = req.results else { exit(0) }
    // sort top-to-bottom, left-to-right
    let sorted = obs.sorted { a, b in
        let ay = 1 - a.boundingBox.maxY, by = 1 - b.boundingBox.maxY
        if abs(ay - by) > 0.01 { return ay < by }
        return a.boundingBox.minX < b.boundingBox.minX
    }
    for o in sorted {
        if let c = o.topCandidates(1).first { print(c.string) }
    }
} catch {
    print("error: \(error)")
    exit(1)
}
