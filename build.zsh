#!/bin/zsh
set -euo pipefail
cd "${0:A:h}"
export MACOSX_DEPLOYMENT_TARGET=14.0
output="${1:-$PWD/build/NCMFlow.app}"
if [[ -e "$output" || -L "$output" ]]; then echo "请指定尚不存在的输出路径"; exit 2; fi
mkdir -p build/Flow.iconset
stage="$(mktemp -d "/private/tmp/ncmflow-mac.XXXXXXXX")"
app="$stage/NCMFlow.app/Contents"
mkdir -p "$app/MacOS" "$app/Resources/src" "$app/Resources/tools"
swiftc -module-cache-path "$PWD/build/cache" -target arm64-apple-macos14.0 -O mac/main.swift -o "$app/MacOS/NCMFlow"
swift -module-cache-path "$PWD/build/cache" mac/icon.swift
iconutil -c icns build/Flow.iconset -o "$app/Resources/Flow.icns"
cp mac/Info.plist "$app/"
cp LICENSE "$app/Resources/"
cp src/{panel,transitions,warm,client-adapter,aac-timing,gapless-engine,netease-gapless}.js "$app/Resources/src/"
cp tools/{manual,cdp_probe}.py "$app/Resources/tools/"
python3 -I -B mac/runtime.py "$app"
plutil -lint "$app/Info.plist"
codesign --force --sign - "$app/MacOS/FlowHelper"
codesign --force --sign - "$stage/NCMFlow.app"
codesign --verify --deep --strict "$stage/NCMFlow.app"
ditto --norsrc "$stage/NCMFlow.app" "$output"
codesign --verify --deep --strict "$output"
