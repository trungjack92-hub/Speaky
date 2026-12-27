"""Apply V4.3 over V4.2, retaining unrelated changes and release numbering."""
from pathlib import Path
import re
import subprocess
import sys
ROOT=Path(__file__).resolve().parents[1]
def run(args,**kwargs):
    return subprocess.run(['git',*args],cwd=ROOT,check=True,**kwargs)
def main():
    manifest=ROOT/'lesson_versions.py';html=ROOT/'static/index.html'
    current=manifest.read_text();index=html.read_text()
    match=re.search(r"(?m)^RELEASE = '(\d{9})'$",current)
    if not match:raise ValueError('Cannot identify current release.')
    if (ROOT/'visual_storytelling_v1.py').exists() and "DATA_TARGET = '000000009'" in current:
        print('Visual Word Building V4.3 already installed.');return
    if "DATA_TARGET = '000000008'" not in current or not (ROOT/'vocabulary_quality_v42.py').exists():
        raise ValueError('Install Visual Word Building V4.2 first.')
    if int(match[1])>=999999999:raise ValueError('Release number exhausted.')
    for attr,asset in [('src','visual-word-building.js'),('href','visual-word-building.css')]:
        pattern=r'('+attr+r'=["\'](?:/static/)?'+re.escape(asset)+r')(?:\?[^"\']*)?(["\'])'
        index,n=re.subn(pattern,lambda m:m[1]+'?v=visual-word-building-v43'+m[2],index)
        if n!=1:raise ValueError('Could not locate '+asset+' in index.html.')
    next_release='%09d'%(int(match[1])+1)
    payload=(ROOT/'scripts/visual_word_building_v43.diff').read_text()
    payload=''.join(' \n' if line=='~\n' else line for line in payload.splitlines(keepends=True))
    payload=payload.replace("-RELEASE = '000000017'","-"+match[0]).replace("+RELEASE = '000000018'","+RELEASE = '"+next_release+"'")
    run(['diff','--quiet','--','static/index.html'])
    run(['diff','--cached','--quiet','--','static/index.html'])
    run(['apply','--check','--index','-'],input=payload,text=True)
    run(['apply','--index','-'],input=payload,text=True)
    html.write_text(index)
    run(['add','--','static/index.html'])
    print('Visual Word Building V4.3 installed. Release '+next_release+'; data target 000000009. Existing approved images retained. Changes staged.')
if __name__=='__main__':
    try:main()
    except (ValueError,OSError,subprocess.CalledProcessError) as exc:
        print('Installation stopped:',exc,file=sys.stderr);sys.exit(1)
