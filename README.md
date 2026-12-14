# NCMFlow for Mac

想把专辑里连着的两首歌一口气听完。NCMFlow 在网易云音乐 Mac 客户端的播放栏里加一个波形按钮，提前准备下一首，默认按原轨衔接。

**[下载 Apple Silicon 试用版 0.5.1](https://github.com/1yAij/NCMFlow-Mac/releases/download/v0.5.1-beta.1/NCMFlow-0.5.1-beta.1-arm64.zip)** · [版本与校验值](https://github.com/1yAij/NCMFlow-Mac/releases/tag/v0.5.1-beta.1) · [从源码构建](#从源码构建)

仅支持 Apple Silicon、macOS 14 及以上、官方网易云音乐 **3.1.12（3444）**，安装路径为 `/Applications/NeteaseMusic.app`。在 macOS 26 的 M4 上开发，其他环境未逐一验证。版本或签名不匹配时会停止。请勿为了试用而安装来源不明的旧客户端。此仓库不提供 Windows 插件。

> [!IMPORTANT]
> 这是个人实验项目，未获网易云音乐官方授权。使用前请阅读[网易云音乐服务条款](https://y.music.163.com/g/yida/36a81250504747a19283b29e4e9ff38c)，特别是第 8.5 和 8.6 条，存在服务或账号受限风险。
>
> 每次确认后会启用仅监听本机的调试端口。其他本机程序可能借此控制已登录的网易云窗口。仅在可信设备上使用。**关闭面板、停用无缝或关闭窗口都不会关闭端口。请按 ⌘Q 完全退出网易云。**
>
> 试用包采用本机临时签名，未通过 Apple Developer ID 签名与公证。macOS 可能拦截下载的 App。若被拦截，请停止使用此包，保留 Gatekeeper 和 SIP。熟悉开发的用户可以先审查源码，再自行构建。

## 怎么听

1. 核对「关于网易云音乐」中的版本和构建号。下载 Release 里的 arm64 压缩包，解压后打开 NCMFlow。包内已带运行组件，用户无需安装 Python 或 Node.js。
2. 阅读提示后决定是否启用。正在播放时会先请求正常退出网易云，确认重开会中断音乐。取消不会进入调试模式。
3. 在网易云重新选一首在线歌曲，按专辑顺序、1 倍速播放。点音质选择旁的红色波形，保持「原轨无缝」，等到「下一首已备好」。直接拖到曲尾时，预载可能来不及。
4. 要恢复原版，按 ⌘Q 完全退出网易云，从官方图标打开。启动失败也请确认已完全退出网易云。卸载时再把 NCMFlow.app 移到废纸篓即可。没有自动启动项、后台更新服务或对官方应用包的改动。

## 播放细节

- 原轨无缝按同一个 Web Audio 时钟排列音轨，保留作品本身的静音。交叉淡化与实验性节拍过渡可手动选。默认保护同专辑音轨。节拍估算不等于乐句识别。
- 首次播放需要下载、解码。内存缓存最多 4 首或 320 MiB，闲置约 5 分钟过期。刚听完再返回，可在音源版本、音质与授权仍符合条件时复用缓存。活动音轨、网络与解码另占内存。停用接管或完全退出清空插件缓存，不导出音乐。
- 仅使用官方播放流程返回的可用音源。不会解密本地下载、提供会员解锁或分发录音。未就绪、超限、受限或不支持的音源可能仍由官方播放或出现停顿。
- 接管时由 Web Audio 输出，可能重采样。沉浸声、官方音效、独占输出和系统媒体控制未保证等效。推荐先用普通无损试听。
- 反馈问题请提供系统版本、芯片、客户端版本与操作步骤。请勿公开账号信息、调试地址、完整日志、音乐文件或含私人信息的截图。

## 从源码构建

需要 Apple Silicon Mac、Command Line Tools、python.org 的 CPython 3.13 universal2 和 Node.js（测试）。构建时从该 Python 复制精简运行组件，使用源码目录中的脚本生成图标和临时签名。输出目录必须尚不存在。

```sh
python3.13 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r requirements-macos.txt
node --test tests/*.test.*
zsh build.zsh
python3 tests/package_check.py build/NCMFlow.app
```

打包检查只验证签名、依赖、内置组件和无效命令拒绝。另可运行 `build/NCMFlow.app/Contents/MacOS/FlowHelper check` 验证官方客户端的签名和版本，不会启动网易云。没有符合要求的客户端时，此项不通过。

## 来源和许可

基于 [Xy2002/ncm-gapless](https://github.com/Xy2002/ncm-gapless/tree/3655f0655db6425726017076ed9fc41e45d93258) 的播放控制、适配和启动代码，保留 [MIT 许可](LICENSE)。本项目增加了 Swift 启动器、内嵌控制面板、缓存复用与过渡设置。打包使用的 CPython 与 websocket-client 保留各自许可，随 App 放在 Contents/Resources/Licenses。商标属于各自权利人。
