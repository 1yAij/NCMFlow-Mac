"""Manual-only subset of Xy2002/ncm-gapless, MIT. No automation or setup."""
import json, re, plistlib, subprocess, time, sys, socket
from pathlib import Path
from cdp_probe import evaluate, get_page
ROOT = Path(__file__).resolve().parents[1]
APP = Path('/Applications/NeteaseMusic.app')
def find_client(client_path=None):
    candidates = [Path(client_path).expanduser()] if client_path else [
        app for base in (Path("/Applications"), Path.home() / "Applications")
        for app in base.glob("*.app")
    ]
    clients = {}
    for app in candidates:
        try:
            app = app.resolve()
            with (app / "Contents/Info.plist").open("rb") as stream:
                info = plistlib.load(stream)
        except (OSError, plistlib.InvalidFileException):
            continue
        if info.get("CFBundleIdentifier") != "com.netease.163music":
            continue
        if info.get("CFBundleExecutable") != "NeteaseMusic":
            raise RuntimeError("NCM_EXECUTABLE_UNVERIFIED")
        version = f'{info.get("CFBundleShortVersionString")}.{info.get("CFBundleVersion")}'
        if not re.fullmatch(r"\d+(\.\d+){2,3}", version):
            raise RuntimeError("CLIENT_VERSION_UNVERIFIED")
        if not (app / "Contents/MacOS/NeteaseMusic").is_file():
            raise RuntimeError("NCM_EXECUTABLE_MISSING")
        verify_client_signature(app)
        clients[app] = version
    if len(clients) != 1:
        raise RuntimeError("NCM_INSTALLATION_NOT_UNIQUE_USE_CLIENT_PATH")
    return next(iter(clients))


def verify_client_signature(app):
    try:
        subprocess.run(["/usr/bin/codesign", "--verify", "--strict",
                        '-R=anchor apple generic and identifier "com.netease.163music"', str(app)],
                       check=True, capture_output=True, timeout=20)
        identity = subprocess.run(["/usr/bin/codesign", "-d", "--verbose=2", str(app)],
                                  check=True, capture_output=True, text=True, timeout=10)
    except (OSError, subprocess.SubprocessError):
        raise RuntimeError("NCM_CLIENT_SIGNATURE_INVALID") from None
    # App Store certificates differ from Developer ID certificates; use the signed team.
    if "TeamIdentifier=43B53CMF9D" not in identity.stderr.splitlines():
        raise RuntimeError("NCM_CLIENT_PUBLISHER_UNVERIFIED")


def running_commands():
    result = subprocess.run(["/usr/bin/pgrep", "-x", "NeteaseMusic"], capture_output=True, text=True)
    if result.returncode == 1:
        return []
    result.check_returncode()
    pids = result.stdout.split()
    if not pids or any(not pid.isdigit() for pid in pids):
        raise RuntimeError("NCM_PROCESS_DISCOVERY_FAILED")
    result = subprocess.run(["/bin/ps", "-ww", "-p", ",".join(pids), "-o", "args="],
                            capture_output=True, text=True)
    if result.returncode == 1:
        return []
    result.check_returncode()
    return [line.strip() for line in result.stdout.splitlines() if line.strip()]


def available_port():
    for port in (0,):
        with socket.socket() as listener:
            try:
                listener.bind(("127.0.0.1", port))
                return listener.getsockname()[1]
            except OSError:
                if port == 0:
                    raise RuntimeError("NCM_NO_FREE_PORT") from None


def find_port(*, launch=False, client_path=None, restart=False, check=None):
    app = find_client(client_path)
    commands = running_commands()
    executable = str(app / "Contents/MacOS/NeteaseMusic")
    for command in commands:
        if command != executable and not command.startswith(executable + " "):
            continue
        match = re.search(r"(?:^|\s)--remote-debugging-port(?:=|\s+)(\d+)(?:\s|$)", command)
        if match:
            port = int(match[1])
            deadline = time.monotonic() + (30 if restart else 0)
            while True:
                if check:
                    check()
                try:
                    get_page(port)
                    return port
                except (OSError, ValueError, RuntimeError):
                    if not restart:
                        break
                    if time.monotonic() >= deadline:
                        raise RuntimeError("NCM_DEBUG_PORT_NOT_READY") from None
                    if command not in running_commands():
                        raise RuntimeError("NCM_NOT_RUNNING") from None
                    time.sleep(.25)
    if commands:
        if not restart:
            raise RuntimeError("NCM_EXIT_AND_RESTART_WITH_LAUNCHER")
        if any(command != executable and not command.startswith(executable + " ") for command in commands):
            raise RuntimeError("NCM_OTHER_CLIENT_RUNNING")
        raise RuntimeError("PLEASE_QUIT_FIRST")
    elif not launch:
        raise RuntimeError("NCM_NOT_RUNNING")
    if check:
        check()
    port = available_port()
    subprocess.run(["/usr/bin/open", "-a", str(app), "--args",
                    "--remote-debugging-address=127.0.0.1",
                    f"--remote-debugging-port={port}"], check=True, capture_output=True, timeout=10)
    deadline = time.monotonic() + 30
    appeared = False
    while time.monotonic() < deadline:
        if check:
            check()
        try:
            get_page(port)
            return port
        except (OSError, ValueError, RuntimeError):
            pass
        if restart:
            current = any(command == executable or command.startswith(executable + " ") for command in running_commands())
            if appeared and not current:
                raise RuntimeError("NCM_NOT_RUNNING")
            appeared = appeared or current
        time.sleep(.25)
    raise RuntimeError("NCM_START_TIMEOUT")


def value(port, expression, *, user_gesture=False):
    response = evaluate(port, expression, user_gesture=user_gesture)
    result = response.get("result", {})
    if response.get("error") or result.get("exceptionDetails") or "value" not in result.get("result", {}):
        raise RuntimeError("NCM_SCRIPT_ERROR_UNSUPPORTED_CLIENT_OR_STATE")
    return result["result"]["value"]


def install_patch(port, *, check=None):
    adapter = (ROOT / "src/client-adapter.js").read_text(encoding="utf-8")
    probe = adapter + "\n;window.NcmGapless?.installed ? ({ready:true}) : window.NcmGaplessClient.startupReadiness(window);"
    deadline = time.monotonic() + 30
    readiness = {}
    while time.monotonic() < deadline:
        if check:
            check()
        try:
            readiness = value(port, probe)
            if not isinstance(readiness, dict):
                readiness = {}
            if readiness.get("ready"):
                break
        except (OSError, ValueError, RuntimeError):
            pass
        time.sleep(.25)
    else:
        if readiness.get("error") in ("CLIENT_PLAYBACK_CONTRACT_UNSUPPORTED", "CLIENT_VERSION_UNVERIFIED",
                                      "CLIENT_BRIDGE_MISSING", "WEBPACK_RUNTIME_UNSUPPORTED", "PLAYBACK_INTERFACE_MISSING"):
            raise RuntimeError(readiness["error"])
        raise RuntimeError("NCM_STARTUP_NOT_READY")
    if check:
        check()
    source = "\n".join((ROOT / "src" / name).read_text(encoding="utf-8") for name in (
        "client-adapter.js", "aac-timing.js", "transitions.js", "warm.js", "gapless-engine.js", "netease-gapless.js"))
    panel=(ROOT/'src/panel.js').read_text(encoding="utf-8")
    expression = source + "\n;if (!window.NcmGapless.installed) window.NcmGapless.install();\n" + panel + "\n;({installed:!!window.NcmGapless.installed,panel:!!document.getElementById('ncmflow-050')});"
    return value(port, expression, user_gesture=True)


def main():
    import websocket
    if len(sys.argv) != 2 or sys.argv[1] not in ("check", "install"):
        raise RuntimeError("ACTION")
    if not (APP / "Contents/Info.plist").is_file():
        raise RuntimeError("MISSING")
    with (APP/'Contents/Info.plist').open('rb') as fd:
        info=plistlib.load(fd)
    if (info['CFBundleShortVersionString'],info['CFBundleVersion']) != ('3.1.12','3444'):
        raise RuntimeError('VERSION')
    find_client(APP)
    if len(sys.argv)>1 and sys.argv[1]=='check':
        print('READY')
        return
    if running_commands():
        raise RuntimeError('OPEN')
    time.sleep(1.6)
    port=find_port(launch=True,client_path=APP)
    state=install_patch(port)
    if not state.get('installed') or not state.get('panel'):
        raise RuntimeError('PANEL')
    print('READY')

if __name__=='__main__':
    try:
        main()
    except Exception as e:
        reason=str(e)
        if isinstance(e,ImportError): print('DEPENDENCY')
        elif isinstance(e,RuntimeError) and re.fullmatch('[A-Z_]+',reason): print(reason)
        else: print('ERROR')
        sys.exit(1)
