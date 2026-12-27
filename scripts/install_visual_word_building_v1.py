"""Install Visual Word Building V1 over Semantic Vocabulary V2."""
from pathlib import Path
import ast
import re
import subprocess
import sys

ROOT=Path(__file__).resolve().parents[1]
def run(args,**kwargs):
    return subprocess.run(['git',*args],cwd=ROOT,check=True,**kwargs)

def extend_visual_read(source):
    # Restrict edits to the HTTP middleware, preserving any other allowlist
    # entries installed by independent patches (ads, discovery, etc).
    start=source.index("async def protect(")
    end=source.index("\n@app.",start)
    section=source[start:end]
    if "public_visual_read" in section:
        raise ValueError("Visual read middleware already present; inspect before reinstalling.")
    section,n=re.subn(r"(?m)^(    public_discussion_read = [^\n]+)$",
        lambda m:m[0]+"\n    public_visual_read = method in ('GET','HEAD') and re.fullmatch(r'/api/visual-word-building/[a-f0-9]{32}', path) is not None",section)
    if n!=1:raise ValueError("Could not locate public discussion read guard.")
    section,n=re.subn(r"(?m)(^\s+if not public_discussion_read\b)",r"\1 and not public_visual_read",section)
    if n!=1:raise ValueError("Could not locate public-read error guard.")
    section,n=re.subn(r"(?m)(\bor public_discussion_read\b)",r"\1 or public_visual_read",section)
    if n!=1:raise ValueError("Could not locate guest-read allowlist.")
    updated=source[:start]+section+source[end:]
    ast.parse(updated)
    return updated

def remove_middleware_hunks(payload):
    # The original V1 payload contained three fixed context hunks in main.py.
    # Remove just those hunks; preserve all other patch contents and checks.
    pieces=re.split(r"(?m)(?=^diff --git )",payload)
    removed=0
    for i,piece in enumerate(pieces):
        if not piece.startswith("diff --git a/main.py b/main.py\n"):continue
        hunks=re.split(r"(?m)(?=^@@ )",piece)
        keep=[hunks[0]]
        for hunk in hunks[1:]:
            if re.match(r"^@@ -\d+(?:,\d+)? \+\d+(?:,\d+)? @@ async def protect\(",hunk):
                if "public_visual_read" not in hunk:
                    raise ValueError("Unexpected middleware hunk; refusing to remove it.")
                removed+=1
            else:keep.append(hunk)
        pieces[i]="".join(keep)
    if removed!=3:raise ValueError("Expected three original middleware hunks.")
    return "".join(pieces)

def main():
    manifest=ROOT/'lesson_versions.py';html=ROOT/'static/index.html'
    current=manifest.read_text();index=html.read_text()
    match=re.search(r"(?m)^RELEASE = '(\d{9})'$",current)
    if not match:raise ValueError('Cannot identify current release.')
    if "DATA_TARGET = '000000005'" in current and (ROOT/'visual_word_building.py').exists():
        print('Visual Word Building V1 already installed.');return
    if "DATA_TARGET = '000000004'" not in current or not (ROOT/'semantic_vocabulary_v2.py').exists():
        raise ValueError('Install Semantic Vocabulary V2 first.')
    if int(match[1])>=999999999:raise ValueError('Release number exhausted.')
    # Do not overwrite unrelated changes to the asset loader, e.g. ads.
    if 'visual-word-building.js' in index or 'visual-word-building.css' in index:
        raise ValueError('Visual assets already present; inspect before reinstalling.')
    for asset in ('script.js','smart-lesson-upgrade.js'):
        pattern=r'(src=["\'](?:/static/)?'+re.escape(asset)+r')(?:\?[^"\']*)?(["\'])'
        index,n=re.subn(pattern,lambda m:m[1]+'?v=visual-word-building-v1'+m[2],index)
        if n!=1:raise ValueError('Could not locate '+asset+' in index.html.')
    if index.count('</head>')!=1:raise ValueError('Could not locate index head.')
    index=index.replace('</head>','<link rel="stylesheet" href="visual-word-building.css?v=1">\n</head>',1)
    index,n=re.subn(r'<script\s+src=["\'](?:/static/)?script\.js\?v=visual-word-building-v1["\']></script>',
        lambda m:'<script src="visual-word-building.js?v=1"></script>'+m[0],index)
    if n!=1:raise ValueError('Could not locate app script tag.')
    next_release='%09d'%(int(match[1])+1)
    payload=(ROOT/'scripts/visual_word_building_v1.diff').read_text()
    payload=''.join(' \n' if line=='~\n' else line for line in payload.splitlines(keepends=True))
    payload=payload.replace("-RELEASE = '000000011'","-"+match[0]).replace("+RELEASE = '000000012'","+RELEASE = '"+next_release+"'")
    # Validate the real middleware rather than requiring an exact legacy list.
    main_path=ROOT/'main.py'
    original_main=main_path.read_text()
    extend_visual_read(original_main)
    payload=remove_middleware_hunks(payload)
    # Validate before changing any actual project files. Require the tracked
    # index.html to match disk so we never stage pre-existing uncommitted edits.
    run(['diff','--quiet','--','static/index.html'])
    run(['diff','--cached','--quiet','--','static/index.html'])
    run(['apply','--check','--index','-'],input=payload,text=True)
    run(['apply','--index','-'],input=payload,text=True)
    main_path.write_text(extend_visual_read(main_path.read_text()))
    run(['add','--','main.py'])
    html.write_text(index)
    run(['add','--','static/index.html'])
    print('Visual Word Building V1 installed. Release '+next_release+'; data target 000000005. Changes staged.')
if __name__=='__main__':
    try:main()
    except (ValueError,OSError,subprocess.CalledProcessError) as exc:
        print('Installation stopped:',exc,file=sys.stderr);sys.exit(1)
