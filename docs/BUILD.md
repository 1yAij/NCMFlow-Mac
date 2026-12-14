# 从源码构建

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

基于 [Xy2002/ncm-gapless](https://github.com/Xy2002/ncm-gapless/tree/3655f0655db6425726017076ed9fc41e45d93258) 的播放控制、适配和启动代码，保留 [MIT 许可](../LICENSE)。本项目增加了 Swift 启动器、内嵌控制面板、缓存复用与过渡设置。打包使用的 CPython 与 websocket-client 保留各自许可，随 App 放在 Contents/Resources/Licenses。商标属于各自权利人。
