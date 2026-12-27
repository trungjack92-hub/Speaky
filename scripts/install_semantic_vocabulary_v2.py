"""Install contextual vocabulary review over the unified Smart Upgrade V3."""
from pathlib import Path
import re,subprocess,sys

ROOT=Path(__file__).resolve().parents[1]
def main():
    manifest=ROOT/'lesson_versions.py';html=ROOT/'static/index.html'
    current=manifest.read_text();index=html.read_text()
    match=re.search(r"(?m)^RELEASE = '(\d{9})'$",current)
    if not match:raise ValueError('Could not identify current release code.')
    if "DATA_TARGET = '000000004'" in current and (ROOT/'semantic_vocabulary_v2.py').exists():
        print('Semantic Vocabulary V2 already installed.');return
    if "DATA_TARGET = '000000003'" not in current or not (ROOT/'vocabulary_topics.py').exists():
        raise ValueError('Install Smart Lesson Upgrade V3 - Vocabulary Topics first.')
    for asset in ('script.js','smart-lesson-upgrade.js'):
        pattern=r'(src=["\'](?:/static/)?'+re.escape(asset)+r')(?:\?[^"\']*)?(["\'])'
        index,n=re.subn(pattern,lambda m:m[1]+'?v=semantic-vocabulary-v2'+m[2],index)
        if n!=1:raise ValueError('Could not locate '+asset+' in index.html.')
    if index.count('</head>')!=1:raise ValueError('Could not locate index head.')
    index=index.replace('</head>','<link rel="stylesheet" href="semantic-vocabulary-v2.css?v=2">\n</head>',1)
    payload=(ROOT/'scripts/semantic_vocabulary_v2.diff').read_text()
    # Preserve blank context lines without trailing whitespace in the outer patch.
    payload=''.join(' \n' if line=='~\n' else line for line in payload.splitlines(keepends=True))
    payload=payload.replace(" RELEASE = '000000010'"," "+match[0])
    subprocess.run(['git','apply','--check','-'],cwd=ROOT,input=payload,text=True,check=True)
    subprocess.run(['git','apply','-'],cwd=ROOT,input=payload,text=True,check=True)
    next_release='%09d'%(int(match[1])+1)
    manifest.write_text(manifest.read_text().replace(match[0],"RELEASE = '"+next_release+"'",1))
    html.write_text(index)
    print('Semantic Vocabulary V2 installed. Release '+next_release+'; data target 000000004.')
if __name__=='__main__':
    try:main()
    except (ValueError,OSError,subprocess.CalledProcessError) as exc:
        print('Installation stopped:',exc,file=sys.stderr);sys.exit(1)
