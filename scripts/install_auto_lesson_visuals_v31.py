from pathlib import Path
import re
root=Path(__file__).resolve().parents[1]
p=root/'static/index.html';old=p.read_bytes();new=old
for name in (b'script.js',b'smart-lesson-upgrade.js'):
    pattern=rb'(?<=[/"\x27])('+re.escape(name)+rb')(?:\?[^"\x27\s<>]*)?(?=["\x27])'
    new,n=re.subn(pattern,rb'\1?v=auto-visual-v31',new)
    if n!=1:raise SystemExit('Could not uniquely locate '+name.decode()+'; index.html unchanged.')
if new!=old:
    tmp=p.with_suffix('.auto-visual-tmp');tmp.write_bytes(new);tmp.chmod(p.stat().st_mode)
    if p.read_bytes()!=old:tmp.unlink();raise SystemExit('index.html changed concurrently.')
    tmp.replace(p)
print('Speaky automatic illustrations V3.1 browser assets ready.')
