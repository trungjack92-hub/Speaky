"""V5.2: separate study lanes and additive source-grounded short chunks."""
from pathlib import Path
import re,subprocess,sys
ROOT=Path(__file__).resolve().parents[1]
def run(args,**kw):return subprocess.run(['git',*args],cwd=ROOT,check=True,**kw)
def main():
    manifest=ROOT/'lesson_versions.py';html=ROOT/'static/index.html'
    current=manifest.read_text();index=html.read_text()
    if (ROOT/'vocabulary_chunks_v52.py').exists():
        if "DATA_TARGET = '000000011'" not in current:raise ValueError('Partial install detected.')
        print('Visual Word Building V5.2 already installed.');return
    m=re.search(r"(?m)^RELEASE = '(\d{9})'$",current)
    if not m or "DATA_TARGET = '000000010'" not in current or not (ROOT/'visual_landscape_v51.py').exists():
        raise ValueError('Install Visual Word Building V5.1 first.')
    if int(m[1])>=999999999:raise ValueError('Release number exhausted.')
    next_release='%09d'%(int(m[1])+1)
    for attr,asset in [('src','script.js'),('src','visual-word-building.js'),('href','visual-word-building.css'),('src','smart-lesson-upgrade.js')]:
        pattern=r'('+attr+r'=["\'](?:/static/)?'+re.escape(asset)+r')(?:\?[^"\']*)?(["\'])'
        index,n=re.subn(pattern,lambda x:x[1]+'?v=visual-word-building-v52'+x[2],index)
        if n!=1:raise ValueError('Cannot locate '+asset+' in index.html.')
    payload=(ROOT/'scripts/visual_word_building_v52.diff').read_text()
    payload=''.join(' \n' if line=='~\n' else line for line in payload.splitlines(keepends=True))
    payload=payload.replace("-RELEASE = '000000022'","-"+m[0]).replace("+RELEASE = '000000023'","+RELEASE = '"+next_release+"'")
    run(['diff','--quiet','--','static/index.html'])
    run(['diff','--cached','--quiet','--','static/index.html'])
    run(['apply','--check','--index','-'],input=payload,text=True)
    run(['apply','--index','-'],input=payload,text=True)
    html.write_text(index);run(['add','--','static/index.html'])
    print('Visual Word Building V5.2 installed. Release '+next_release+'; data target 000000011. Changes staged.')
if __name__=='__main__':
    try:main()
    except (ValueError,OSError,subprocess.CalledProcessError) as exc:
        print('Installation stopped:',exc,file=sys.stderr);sys.exit(1)
