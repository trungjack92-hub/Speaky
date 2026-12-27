"""Install V5.1 landscape visual word building over the V5 adaptive layout."""
from pathlib import Path
import re,subprocess,sys
ROOT=Path(__file__).resolve().parents[1]
def run(args,**kwargs):return subprocess.run(['git',*args],cwd=ROOT,check=True,**kwargs)
def main():
    current=(ROOT/'lesson_versions.py').read_text()
    if (ROOT/'visual_landscape_v51.py').exists():
        if "DATA_TARGET = '000000010'" not in current:raise ValueError('Partial install detected.')
        print('Visual Word Building V5.1 already installed.');return
    match=re.search(r"(?m)^RELEASE = '(\d{9})'$",current)
    if not match or "DATA_TARGET = '000000009'" not in current:raise ValueError('Expected Visual Word Building V4.3+ data version 000000009. Install preceding patches first.')
    if not (ROOT/'tests/adaptive_vocabulary_v5_smoke.cjs').exists():raise ValueError('Install Adaptive Vocabulary Layout V5 first.')
    if int(match[1])>=999999999:raise ValueError('Release number exhausted.')
    next_release='%09d'%(int(match[1])+1)
    payload=(ROOT/'scripts/visual_word_building_v51.diff').read_text()
    payload=''.join(' \n' if line=='~\n' else line for line in payload.splitlines(keepends=True))
    payload=payload.replace("-RELEASE = '000000021'","-"+match[0]).replace("+RELEASE = '000000022'","+RELEASE = '"+next_release+"'")
    run(['apply','--check','--index','-'],input=payload,text=True)
    run(['apply','--index','-'],input=payload,text=True)
    print('Visual Word Building V5.1 installed. Release '+next_release+'; data target 000000010. Changes staged.')
if __name__=='__main__':
    try:main()
    except (ValueError,OSError,subprocess.CalledProcessError) as exc:
        print('Installation stopped:',exc,file=sys.stderr);sys.exit(1)
