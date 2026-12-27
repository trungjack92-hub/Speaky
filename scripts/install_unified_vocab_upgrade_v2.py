"""Apply the single-button topical vocabulary upgrade to Semantic Vocabulary V1."""
from pathlib import Path
import re
import subprocess
import sys

ROOT=Path(__file__).resolve().parents[1]
def main():
    manifest=ROOT/'lesson_versions.py'
    html=ROOT/'static/index.html'
    current=manifest.read_text()
    index=html.read_text()
    match=re.search(r"(?m)^RELEASE = '(\d{9})'$",current)
    if not match:
        raise ValueError('Could not identify current release code.')
    if "DATA_TARGET = '000000003'" in current and 'vocabulary_topics' in current:
        print('Unified vocabulary upgrade already installed.')
        return
    if "DATA_TARGET = '000000002'" not in current or not (ROOT/'vocabulary_topics.py').exists():
        raise ValueError('Install Semantic Vocabulary Topics V1 before this patch.')
    # Check both cache anchors before any source edit.
    for asset in ('script.js','smart-lesson-upgrade.js'):
        pattern=r'(src=["\'](?:/static/)?'+re.escape(asset)+r')(?:\?[^"\']*)?(["\'])'
        index,n=re.subn(pattern,lambda m:m[1]+'?v=unified-topics-v2'+m[2],index)
        if n!=1:
            raise ValueError('Could not identify '+asset+' in index.html.')
    payload=(ROOT/'scripts/unified_vocab_upgrade_v2.diff').read_text()
    # Restore blank context lines escaped to keep the outer patch whitespace-clean.
    payload="".join(" \n" if line=="~\n" else line for line in payload.splitlines(keepends=True))
    payload=payload.replace(" RELEASE = '000000009'"," "+match[0])
    # Refuse context mismatches rather than overwriting unrelated local edits.
    subprocess.run(['git','apply','--check','-'],cwd=ROOT,input=payload,text=True,check=True)
    subprocess.run(['git','apply','-'],cwd=ROOT,input=payload,text=True,check=True)
    next_release='%09d'%(int(match[1])+1)
    manifest.write_text(manifest.read_text().replace(match[0],"RELEASE = '"+next_release+"'",1))
    html.write_text(index)
    print('Unified vocabulary upgrade installed. Release '+next_release+'; data target 000000003.')

if __name__=='__main__':
    try: main()
    except (ValueError, OSError, subprocess.CalledProcessError) as exc:
        print('Installation stopped:',exc,file=sys.stderr)
        sys.exit(1)
