"""UI-only installer for V2.4; requires V2.3. No database changes."""
from pathlib import Path
import base64,re,subprocess,sys,zlib
ROOT=Path(__file__).resolve().parents[1]
PAYLOAD=(
    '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'
    '+pVWA4ugahPkKZXz7SxnAlOEf69QEt+kkb+8ffubHor/Nz+ckBb4oWZwngAbx4WU+PbNDyKxkH0F6uN3B1ovfveHoF3w10Rl'
    '8TlwQ3FrrSFmBfPlfa6aH/BI0j4Ge2LspJeFE9Ou2JYRhFG7AloAaEJVjY2zX7Qf7J3XzvD3Gzf0B8hm3tyc5SJ3IAMKOJMO'
    'ZagzxnTny6oDKxNkLkf1DcyZmFuKDgksj3SIGAhhCENVGRMcj6vkp9oyFKlYLxa9DWpN0x64/gleRmVsWnqDdF65O2XsPc4F'
    'KtyBXHf2bIXhQZSqs7ncW6id9zdffeTr1e7Zoil8Tpq8PDHE5uoqPU5FpC4v1vMpoicXZSVyj4jc/DiAQm1sfZTbESPVjrjj'
    'CYBcpc3vHooBEX1+BRmizyIKY/VIYbS7zTcyKrclRZ4oKMyEnF/dBcEqSpBJm1Wgqb/YPz09fHlcxF3SqbYlYPiRt7JZFFgZ'
    'p7HExqbDmoZeg7lWJnlgUv1FnYplEcO5THBg87llzpQOUMky6SGXx9AumLw3NyNbipQSUYXx8fzl0beOjvefInXzcoLAbuHK'
    'VlXdf4q02z89en2ItZXSCuUXWQQjCWx2DeI6osnEW5PMKEO950IiRKqkRwU2hz+3/+zF00MOXESLK1jIeIK5WSfLmmYxqExT'
    'EVF0k1RMqk5aiUoZheWtp8ubT1e3v75+LWgCs1jKiXwguciXPFSB6YuX+wenRweIakmHnPEdvSs2EUa/frB/8gq5ROex7mjj'
    '6/uvTk5f7j892j/W8mx3CJi5YQCMjUVevHz++eHJydFzYjF9kMRd7iUIEJ8dvTw8ONXRBkpQAGHaN/ef7h8fHH4GqR03RMHv'
    'i7Ivnj5/Bvx2QOUHIb9UnPK+88XhsXb6XHt1An3Rhxi3ht4DsvEZ9qKi82LTkrItfYRBUVGmz9u3RXg6F6PCQq0S02DH0g3D'
    'MPPcBNcQ9oyyobB6P1vsYct76he2sFsVG/PQpeCCp17g+W8wH9lcq9/uvft/6LGW984HvXd/h7j80YCMlf/DrZT09s3bOTQG'
    'LkaJqVvz5TMequtbeMZXAcDso8Foy+MeePX+wka/KbdvZ21aD5IDZM6qY9vxvgNeshskaUYLPDZZxmq81ArNSzEOvnA0ndJq'
    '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'
    'bOSDfwPRuscr'
)
def git(*args,**kw):
    return subprocess.run(['git',*args],cwd=ROOT,check=True,**kw)
def main():
    manifest=ROOT/'lesson_versions.py';html=ROOT/'static/index.html'
    current=manifest.read_text();index=html.read_text()
    if (ROOT/'UNIFIED_LESSON_NAV_V24.md').exists():
        if 'unified-lesson-nav-v24' not in index:raise ValueError('Partial V2.4 installation detected; stop.')
        print('Unified Lesson Navigation V2.4 already installed.');return
    if not (ROOT/'copyright_shared_learning_v23.py').exists() or not (ROOT/'vocabulary_chunks_v52.py').exists() or "DATA_TARGET = '000000011'" not in current:
        raise ValueError('Install Copyright Checker V2.3 and Visual Word Building V5.2 first.')
    m=re.search(r"(?m)^RELEASE = '(\d{9})'$",current)
    if not m or int(m[1])>=999999999:raise ValueError('Invalid release manifest.')
    next_release='%09d'%(int(m[1])+1)
    for asset in ('script.js','copyright-checker-v1.css'):
        pattern=r'((?:src|href)=["\'](?:/static/)?'+re.escape(asset)+r')(?:\?[^"\']*)?(["\'])'
        index,n=re.subn(pattern,lambda x:x[1]+'?v=unified-lesson-nav-v24'+x[2],index)
        if n!=1:raise ValueError('Cannot locate unique '+asset+' in index.html.')
    patch=zlib.decompress(base64.b64decode(PAYLOAD)).decode()
    patch=patch.replace("-RELEASE = '000000027'","-"+m[0]).replace("+RELEASE = '000000028'","+RELEASE = '"+next_release+"'")
    git('diff','--quiet','--','static/index.html')
    git('diff','--cached','--quiet','--','static/index.html')
    git('apply','--check','--index','-',input=patch,text=True)
    git('apply','--index','-',input=patch,text=True)
    html.write_text(index);git('add','--','static/index.html')
    print('Unified Lesson Navigation V2.4 installed. Release '+next_release+'; data target unchanged (000000011). Changes staged.')
if __name__=='__main__':
    try:main()
    except (ValueError,OSError,subprocess.CalledProcessError) as exc:
        print('Installation stopped:',exc,file=sys.stderr);sys.exit(1)
