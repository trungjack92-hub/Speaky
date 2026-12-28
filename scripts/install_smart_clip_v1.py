"""Bump only the exact script.js URL; never patch the long index.html line."""
from pathlib import Path
import re
p=Path(__file__).resolve().parents[1]/'static/index.html'
old=p.read_bytes()
pattern=rb'(?P<prefix>\bsrc\s*=\s*["\x27](?:[^"\x27<>\s]*/)?script\.js)(?:\?[^"\x27<>\s]*)?(?=["\x27])'
new,n=re.subn(pattern,rb'\g<prefix>?v=smart-clip-v1',old)
if n!=1:raise SystemExit('Could not uniquely locate script.js; index.html unchanged.')
if new!=old:
    tmp=p.with_suffix('.smart-clip-tmp')
    tmp.write_bytes(new)
    tmp.chmod(p.stat().st_mode)
    if p.read_bytes()!=old:
        tmp.unlink()
        raise SystemExit('index.html changed concurrently.')
    tmp.replace(p)
print('Speaky Smart Clip V1.0 browser asset ready.')
