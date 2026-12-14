import AppKit
for size in [16,32,128,256,512] {
 for scale in [1,2] {
    let n=size*scale, side=CGFloat(n)
    let bitmap=NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:n,pixelsHigh:n,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
    NSGraphicsContext.current=NSGraphicsContext(bitmapImageRep:bitmap)
    let ctx=NSGraphicsContext.current!.cgContext
    ctx.scaleBy(x:side/1024,y:side/1024)
    let box=NSRect(x:92,y:92,width:840,height:840)
    let shape=NSBezierPath(roundedRect:box,xRadius:192,yRadius:192)
    ctx.saveGState()
    ctx.setShadow(offset:CGSize(width:0,height:-15),blur:28,color:NSColor.black.withAlphaComponent(0.24).cgColor)
    NSColor.systemRed.setFill();shape.fill()
    ctx.restoreGState()
    NSGradient(starting:NSColor(srgbRed:0.91,green:0.04,blue:0.25,alpha:1),ending:NSColor(srgbRed:1,green:0.41,blue:0.32,alpha:1))!.draw(in:shape,angle:72)
    NSColor.white.setStroke()
    let path=NSBezierPath()
    path.lineCapStyle = .round;path.lineWidth=68
    for (i,h) in [103,241,388,188,330,504,212].enumerated() {
        let x=CGFloat(212+i*100)
        path.move(to:NSPoint(x:x,y:512-CGFloat(h)/2))
        path.line(to:NSPoint(x:x,y:512+CGFloat(h)/2))
    }
    path.stroke()
    let file="build/Flow.iconset/icon_\(size)x\(size)"+(scale==2 ? "@2x":"")+".png"
    try bitmap.representation(using:.png,properties:[:])!.write(to:URL(fileURLWithPath:file))
 }
}
