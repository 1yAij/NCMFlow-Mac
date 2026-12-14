"""Check an unpacked app without starting or connecting to any music client."""
import os
from pathlib import Path
import subprocess
import sys
import zipfile

app = Path(sys.argv[1]).resolve(strict=True)
contents = app / 'Contents'
subprocess.run(['codesign', '--verify', '--strict', '--deep', str(app)], check=True)
for folder in ('Frameworks', 'MacOS'):
    for binary in (contents / folder).iterdir():
        lines = subprocess.check_output(['otool', '-L', str(binary)], text=True).splitlines()
        for l in lines[1:]:
            dep = l.strip().split(' (')[0]
            if not dep.startswith(('/usr/lib/', '/System/Library/', '@executable_path/../Frameworks/', '/usr/lib/swift/')):
                raise SystemExit(f'Unexpected dependency {dep}')
            if dep.startswith('@executable_path/') and not (contents/'Frameworks'/Path(dep).name).exists():
                raise SystemExit(f'Missing dependency {dep}')
res = contents/'Resources'
with zipfile.ZipFile(res / 'python.zip') as z:
    assert z.testzip() is None
    assert {'pathlib/__init__.py','websocket/__init__.py','urllib/request.py'} <= set(z.namelist())
    assert not any('site-packages/' in name or name.endswith(('.jsonl','.pyc')) for name in z.namelist())
for f in ('LICENSE','Licenses/Python.txt','Licenses/websocket-client.txt','tools/manual.py','tools/cdp_probe.py','src/panel.js'):
    assert (res/f).is_file(), f
for args in ([], ['other'], ['check','extra']):
    r = subprocess.run([str(contents/'MacOS/FlowHelper'), *args], capture_output=True, env={})
    assert r.returncode == 2 and r.stdout.strip() == b'ACTION'
print('OK: signature, linked libraries, packaged modules, notices and rejected actions')
