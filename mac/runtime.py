"""Package only the arm64 subset needed by the local helper. No downloads."""
from importlib import metadata
from pathlib import Path
import hashlib
import base64
import sys
import sysconfig
import subprocess
import zipfile
import platform

if sys.version_info[:2] != (3, 13) or platform.machine() != "arm64":
    raise SystemExit("Use Python.org CPython 3.13 on Apple Silicon.")
root = Path(sys.base_prefix)
stdlib = Path(sysconfig.get_path("stdlib"))
contents = Path(sys.argv[1])
libs = contents / "Frameworks"
res = contents / "Resources"
libs.mkdir()
lic = res / "Licenses"
lic.mkdir()
d = metadata.distribution("websocket-client")
if d.version != "1.9.2":
    raise SystemExit("Expected websocket-client 1.9.2")
def verified(entry):
    data = Path(d.locate_file(entry)).read_bytes()
    digest = base64.urlsafe_b64encode(hashlib.sha256(data).digest()).decode().rstrip("=")
    if entry.hash is None or entry.hash.mode != "sha256" or entry.hash.value != digest:
        raise SystemExit(f"Changed dependency file: {entry}")
    return data
with zipfile.ZipFile(res / "python.zip", "w", zipfile.ZIP_DEFLATED) as z:
    for name in ("", "collections", "encodings", "email", "email/mime", "http", "importlib",
                 "importlib/resources", "importlib/metadata", "json", "logging", "pathlib", "re", "urllib", "xml", "xml/parsers"):
        for p in sorted((stdlib / name).glob("*.py")):
            if p.name.startswith("_sysconfigdata") or p.is_symlink():
                continue
            z.write(p, p.relative_to(stdlib).as_posix())
    for entry in d.files:
        if entry.parent.as_posix() == "websocket" and entry.suffix == ".py" and entry.name != "_wsdump.py":
            z.writestr(str(entry), verified(entry))
        if str(entry).endswith(".dist-info/licenses/LICENSE"):
            (lic / "websocket-client.txt").write_bytes(verified(entry))
if not (lic / "websocket-client.txt").exists():
    raise SystemExit("Missing websocket-client license")
(lic / "Python.txt").write_bytes((stdlib / "LICENSE.txt").read_bytes())
(lic / "Components.txt").write_text(f"CPython {platform.python_version()} (arm64 subset, relocated libraries, sources zipped).\nwebsocket-client {d.version} (runtime subset).\nSee accompanying license texts.\n")
def run(*args):
    subprocess.run(args, check=True)
def slim(src, dest):
    run("lipo", src, "-thin", "arm64", "-output", dest)
    if dest.suffix == ".dylib":
        run("install_name_tool", "-id", "@executable_path/../Frameworks/" + dest.name, dest)
    run("codesign", "--force", "--sign", "-", dest)
slim(root / "Python", libs / "libpython3.13.dylib")
# Local loopback transport only. Native modules use system libraries only.
for mod in """_json binascii _datetime _struct pyexpat fcntl _posixsubprocess select math
_socket array grp _bisect _md5 _sha1 _sha2 _blake2 _sha3 zlib _bz2 _random _scproxy
_opcode _heapq _queue _contextvars unicodedata _decimal _pickle _multibytecodec _codecs_cn""".split():
    src, = (stdlib / "lib-dynload").glob(mod + ".*.so")
    slim(src, libs / src.name)
run("clang", "-arch", "arm64", "-mmacosx-version-min=14.0", "-I"+sysconfig.get_path("include"),
    "mac/helper.c", libs / "libpython3.13.dylib", "-o", contents / "MacOS" / "FlowHelper")
