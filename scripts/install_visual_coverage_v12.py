"""Refresh the two existing browser assets without replacing index.html."""
import re
from pathlib import Path

def install(path):
    old=path.read_bytes()
    new=old
    for name in (b'script.js', b'smart-lesson-upgrade.js'):
        pattern=rb'(src=["\']'+re.escape(name)+rb')(?:\?v=[^"\']*)?(["\'])'
        new,n=re.subn(pattern,lambda m:m[1]+b'?v=visual-coverage-v12'+m[2],new)
        if n!=1:
            raise SystemExit('Unexpected script tag for '+name.decode()+'; index.html unchanged.')
    if new!=old:path.write_bytes(new)

if __name__=='__main__':
    install(Path(__file__).resolve().parents[1]/'static/index.html')
    print('Visual Coverage Recovery V1.2 browser assets ready.')
