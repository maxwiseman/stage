// Vector source for Stage.icns. Draw each resolution at its own pixel density.
import AppKit

let folder = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)

func draw(_ pixels: Int) -> Data {
    let image = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: pixels, pixelsHigh: pixels,
                                bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
                                colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: image)
    let context = NSGraphicsContext.current!.cgContext
    context.scaleBy(x: CGFloat(pixels) / 1024, y: CGFloat(pixels) / 1024)

    let face = NSBezierPath(roundedRect: NSRect(x: 100, y: 100, width: 824, height: 824),
                            xRadius: 188, yRadius: 188)
    context.saveGState()
    context.setShadow(offset: CGSize(width: 0, height: -12), blur: 26,
                      color: NSColor.black.withAlphaComponent(0.24).cgColor)
    NSColor.systemIndigo.setFill()
    face.fill()
    context.restoreGState()
    NSGradient(colors: [
        NSColor(srgbRed: 0.13, green: 0.73, blue: 1, alpha: 1),
        NSColor(srgbRed: 0.14, green: 0.36, blue: 0.96, alpha: 1),
        NSColor(srgbRed: 0.19, green: 0.12, blue: 0.69, alpha: 1)
    ])!.draw(in: face, angle: -70)

    let screen = NSBezierPath(roundedRect: NSRect(x: 239, y: 378, width: 546, height: 354),
                              xRadius: 58, yRadius: 58)
    NSColor.white.withAlphaComponent(0.17).setFill()
    screen.fill()
    NSColor.white.set()
    screen.lineWidth = pixels <= 32 ? 59 : 46
    screen.move(to: NSPoint(x: 512, y: 366))
    screen.line(to: NSPoint(x: 512, y: 273))
    screen.move(to: NSPoint(x: 394, y: 268))
    screen.line(to: NSPoint(x: 630, y: 268))
    screen.lineCapStyle = .round
    screen.stroke()

    let play = NSBezierPath()
    play.move(to: NSPoint(x: 465, y: 638))
    play.line(to: NSPoint(x: 465, y: 472))
    play.line(to: NSPoint(x: 604, y: 555))
    play.close()
    play.lineJoinStyle = .round
    play.lineWidth = 34
    play.fill()
    play.stroke()
    NSGraphicsContext.restoreGraphicsState()
    return image.representation(using: .png, properties: [:])!
}

for size in [16, 32, 128, 256, 512] {
    for scale in [1, 2] {
        let suffix = scale == 2 ? "@2x" : ""
        let name = "icon_\(size)x\(size)\(suffix).png"
        try draw(size * scale).write(to: folder.appendingPathComponent(name))
    }
}
