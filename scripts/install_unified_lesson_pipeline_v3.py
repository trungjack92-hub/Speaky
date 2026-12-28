"""Bump only the existing upgrade JS reference for browser cache invalidation."""
from pathlib import Path
import re
root=Path(__file__).resolve().parents[1]
p=root/'static/index.html'
s=p.read_bytes()
rx=rb'(smart-lesson-upgrade\.js)(?:\?[^"\x27\s<>]*)?(?=["\x27])'
out,n=re.subn(rx,rb'\1?v=unified-pipeline-v3',s)
if n!=1:
    raise SystemExit('Cannot uniquely locate smart-lesson-upgrade.js; index.html unchanged.')
if out!=s:
    temp=p.with_suffix('.pipeline-tmp')
    temp.write_bytes(out)
    temp.chmod(p.stat().st_mode)
    if p.read_bytes()!=s:
        temp.unlink()
        raise SystemExit('index.html changed concurrently; no update.')
    temp.replace(p)
print('Unified lesson pipeline V3.0: browser cache version ready.')
