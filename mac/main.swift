import AppKit
import Foundation

final class Launcher: NSObject, NSApplicationDelegate {
    let target = URL(fileURLWithPath: "/Applications/NeteaseMusic.app")
    var panel: NSPanel!
    let message = NSTextField(labelWithString: "正在检查网易云音乐…")
    var active: [NSRunningApplication] {
        NSRunningApplication.runningApplications(withBundleIdentifier:"com.netease.163music").filter { !$0.isTerminated }
    }
    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.activate(ignoringOtherApps:true)
        panel = NSPanel(contentRect:NSRect(x:0,y:0,width:374,height:140),styleMask:[.titled,.fullSizeContentView],backing:.buffered,defer:false)
        panel.titleVisibility = .hidden
        panel.titlebarAppearsTransparent = true
        panel.isMovableByWindowBackground = true
        panel.hidesOnDeactivate = false
        let icon = NSImageView(frame:NSRect(x:18,y:39,width:66,height:66))
        icon.image = NSApp.applicationIconImage
        icon.imageScaling = .scaleProportionallyUpOrDown
        let title = NSTextField(labelWithString:"NCMFlow")
        title.font = .systemFont(ofSize:20,weight:.bold)
        title.frame = NSRect(x:96,y:88,width:250,height:28)
        message.frame = NSRect(x:96,y:60,width:270,height:21)
        message.font = .systemFont(ofSize:13)
        let note=NSTextField(labelWithString:"本机调试模式 · 退出网易云后关闭")
        note.textColor = .secondaryLabelColor
        note.font = .systemFont(ofSize:11)
        note.frame = NSRect(x:96,y:27,width:264,height:17)
        [icon,title,message,note].forEach{panel.contentView?.addSubview($0)}
        panel.center()
        panel.makeKeyAndOrderFront(nil)
        invoke("check") { self.choose() }
    }
    func choose() {
        let apps=active
        guard apps.isEmpty || (apps.count == 1 && apps.first?.bundleURL?.standardizedFileURL.path == target.path) else {
            fail("请先退出正在运行的网易云音乐，再打开 NCMFlow。");return
        }
        let q=NSAlert()
        q.messageText = apps.isEmpty ? "启用无缝播放？" : "重新打开网易云并启用无缝播放？"
        q.informativeText = (apps.isEmpty ? "" : "当前播放会中断。") +
            "本次会在官方窗口内加载非官方扩展，并打开本机调试端口。其他本机程序可能访问已登录窗口。请只在可信电脑上使用，并留意平台对第三方插件的限制。\n\n关闭面板或停用无缝播放不会关闭端口。请按 ⌘Q 完全退出网易云，下次从官方图标打开即可恢复。"
        q.addButton(withTitle:"取消").keyEquivalent="\r"
        q.addButton(withTitle:apps.isEmpty ? "仅本次启用" : "重新打开并启用")
        panel.orderOut(nil)
        guard q.runModal() == .alertSecondButtonReturn else { NSApp.terminate(nil);return }
        panel.makeKeyAndOrderFront(nil)
        guard let app = apps.first else { launch();return }
        message.stringValue="正在等网易云音乐正常退出…"
        panel.makeKeyAndOrderFront(nil)
        guard app.terminate() else {fail("网易云未退出。请手动按 ⌘Q 退出，再试一次。");return}
        waitUntilClosed(80)
    }
    func waitUntilClosed(_ retries:Int) {
        if active.isEmpty {launch();return}
        if retries<=0 {fail("网易云仍在运行，已取消启动。");return}
        DispatchQueue.main.asyncAfter(deadline:.now()+0.25){self.waitUntilClosed(retries-1)}
    }
    func launch() {
        message.stringValue="正在加载无缝播放和控制面板…"
        invoke("install") {
            self.message.stringValue="加载完成，请在网易云中选歌"
            self.active.first?.activate(options:[])
            DispatchQueue.main.asyncAfter(deadline:.now()+0.55){NSApp.terminate(nil)}
        }
    }
    func invoke(_ action:String, success:@escaping ()->Void) {
        let p=Process(), pipe=Pipe()
        p.executableURL=Bundle.main.bundleURL.appendingPathComponent("Contents/MacOS/FlowHelper")
        p.arguments=[action]
        p.environment=["PATH":"/usr/bin:/bin:/usr/sbin:/sbin","HOME":NSHomeDirectory(),"LC_CTYPE":"UTF-8"]
        p.standardOutput=pipe
        p.standardError=FileHandle.nullDevice
        p.terminationHandler={ process in
            let data=pipe.fileHandleForReading.readDataToEndOfFile()
            let code=String(decoding:data,as:UTF8.self).trimmingCharacters(in:.whitespacesAndNewlines)
            DispatchQueue.main.async {
                if process.terminationStatus==0 && code=="READY" {success();return}
                let reasons=["VERSION":"当前只支持网易云 3.1.12（3444）。更新后请重新验证兼容性。",
                    "DEPENDENCY":"内置组件不完整，请重新获取完整的 NCMFlow。",
                    "MISSING":"请先将官方网易云音乐安装到「应用程序」文件夹。",
                    "OPEN":"网易云正在运行，请先按 ⌘Q 完全退出。",
                    "NCM_CLIENT_SIGNATURE_INVALID":"官方签名校验失败，已停止。",
                    "NCM_CLIENT_PUBLISHER_UNVERIFIED":"无法验证官方开发者，已停止。"]
                self.fail(reasons[code] ?? "无法加载，请按 ⌘Q 退出网易云，关闭临时端口。可从官方图标正常打开。\n"+code)
            }
        }
        do {try p.run()} catch {fail("无法启动内置组件，请检查 NCMFlow 是否完整。")}
    }
    func fail(_ detail:String) {
        panel.orderOut(nil)
        NSApp.activate(ignoringOtherApps:true)
        let alert=NSAlert()
        alert.messageText="NCMFlow 未启动"
        alert.informativeText=detail
        alert.runModal()
        NSApp.terminate(nil)
    }
}
let app=NSApplication.shared
let delegate=Launcher()
app.delegate=delegate
app.setActivationPolicy(.regular)
app.run()
