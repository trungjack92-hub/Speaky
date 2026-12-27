"""Install dedicated Chat Room V1 and vocabulary bottom navigation on V4.4."""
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
    if (ROOT/'static/dedicated-chat-v1.js').exists() and (ROOT/'tests/dedicated_chat_v1_smoke.cjs').exists():
        print('Chat Room V1 already installed.');return
    if "DATA_TARGET = '000000009'" not in current or not (ROOT/'tests/vocabulary_navigation_v44_smoke.cjs').exists():
        raise ValueError('Install Visual Word Building V4.4 first.')
    if int(match[1])>=999999999:raise ValueError('Release number exhausted.')
    for attr,asset in [('src','script.js'),('src','community-home.js'),('src','speaky-navigation.js'),('href','visual-word-building.css')]:
        pattern=r'('+attr+r'=["\'](?:/static/)?'+re.escape(asset)+r')(?:\?[^"\']*)?(["\'])'
        index,n=re.subn(pattern,lambda m:m[1]+'?v=dedicated-chat-v1'+m[2],index)
        if n!=1:raise ValueError('Could not locate '+asset+' in index.html.')
    if 'dedicated-chat-v1.js' in index or 'dedicated-chat-v1.css' in index:raise ValueError('Unexpected existing chat loader.')
    index,n=re.subn(r'</head>', '<link rel="stylesheet" href="dedicated-chat-v1.css?v=1">\n</head>',index,flags=re.I)
    if n!=1:raise ValueError('Could not locate head.')
    index,n=re.subn(r'(<script\b[^>]*\bsrc=["\'](?:/static/)?script\.js\?v=dedicated-chat-v1["\'][^>]*>)',r'<script src="dedicated-chat-v1.js?v=1"></script>\1',index)
    if n!=1:raise ValueError('Could not locate main script tag.')
    next_release='%09d'%(int(match[1])+1)
    payload=(ROOT/'scripts/chat_room_v1.diff').read_text()
    payload=''.join(' \n' if line=='~\n' else line for line in payload.splitlines(keepends=True))
    payload=payload.replace("-RELEASE = '000000019'","-"+match[0]).replace("+RELEASE = '000000020'","+RELEASE = '"+next_release+"'")
    run(['diff','--quiet','--','static/index.html'])
    run(['diff','--cached','--quiet','--','static/index.html'])
    run(['apply','--check','--index','-'],input=payload,text=True)
    run(['apply','--index','-'],input=payload,text=True)
    html.write_text(index)
    run(['add','--','static/index.html'])
    print('Chat Room V1 + vocabulary bottom navigation installed. Release '+next_release+'; data target unchanged (000000009). Changes staged.')
if __name__=='__main__':
    try:main()
    except (ValueError,OSError,subprocess.CalledProcessError) as exc:
        print('Installation stopped:',exc,file=sys.stderr);sys.exit(1)
