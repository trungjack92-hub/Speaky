"""Add admin copyright review without changing private lesson data or existing migrations."""
from pathlib import Path
import difflib,re,subprocess,sys
ROOT=Path(__file__).resolve().parents[1]
def run(args,**kw):return subprocess.run(['git',*args],cwd=ROOT,check=True,**kw)
def rebase_main_script(payload):
    """Rebuild only the main JS diff from exact, unique semantic anchors.
    Preserve any unrelated changes in the long History row and surrounding lines.
    """
    source=(ROOT/'static/script.js').read_text()
    def once(text, old, new, label):
        if text.count(old)!=1:
            raise ValueError('Cannot uniquely locate '+label+'; no changes applied.')
        return text.replace(old,new,1)
    anchor=' }if(timedLesson&&d.lesson_version&&window.SpeakyLessonVersion)'
    replacement=""" }if(timedLesson&&window.SpeakyAuth?.role?.()==='admin'&&/^[a-f0-9]{32}$/.test(d.history_id||'')&&d.media_source!=='omny'){
 const rights=el('button',lang==='vi'?'Bản quyền':'Copyright');rights.type='button';rights.onclick=()=>window.SpeakyCopyright?.openLesson(d.history_id);title.append(rights);
 }const credit=window.SpeakyCopyright?.credit(d);if(credit)title.append(credit);
 if(timedLesson&&d.lesson_version&&window.SpeakyLessonVersion)"""
    updated=once(source,anchor,replacement,'lesson title')
    rows=[line for line in updated.splitlines(keepends=True) if 'function row(x,items,key,' in line and 'publishVideo(x,menu)' in line]
    if len(rows)!=1:
        raise ValueError('Cannot uniquely locate History video action row; no changes applied.')
    row=rows[0]
    history_anchor='actions.append(share)'
    rights=""";if(window.SpeakyAuth?.role?.()==='admin'){const rights=el('button',lang==='vi'?'Bản quyền':'Copyright');rights.onclick=()=>{menu.open=false;window.SpeakyCopyright?.openLesson(x.id)};actions.append(rights)}"""
    updated=once(updated,row,once(row,history_anchor,history_anchor+rights,'History publish action'),'History video action row')
    anchor=' loadRow.append(input, load);'
    replacement=anchor+"""
 if(admin()){const checkCopyright=el('button',lang==='vi'?'Kiểm tra bản quyền':'Check copyright');checkCopyright.type='button';checkCopyright.onclick=()=>window.SpeakyCopyright?.openURL(input.value.trim());loadRow.append(checkCopyright);}"""
    updated=once(updated,anchor,replacement,'YouTube URL controls')
    diff=''.join(difflib.unified_diff(source.splitlines(keepends=True),updated.splitlines(keepends=True),fromfile='a/static/script.js',tofile='b/static/script.js'))
    start='diff --git a/static/script.js b/static/script.js\n'
    if payload.count(start)!=1:
        raise ValueError('Unexpected original Copyright Checker patch format.')
    before,rest=payload.split(start,1)
    boundary=rest.find('\ndiff --git ')
    if boundary<0:raise ValueError('Missing next patch section.')
    return before+start+diff+rest[boundary+1:]

def main():
    manifest=ROOT/'lesson_versions.py';html=ROOT/'static/index.html'
    current=manifest.read_text();index=html.read_text()
    if (ROOT/'copyright_checker_v1.py').exists():
        if 'copyright-checker-v1.js' not in index:raise ValueError('Partial installation detected.')
        print('Copyright Checker V1 already installed.');return
    m=re.search(r"(?m)^RELEASE = '(\d{9})'$",current)
    if not m or "DATA_TARGET = '000000011'" not in current or not (ROOT/'vocabulary_chunks_v52.py').exists():raise ValueError('Install Visual Word Building V5.2 first.')
    if not (ROOT/'public_feed.py').exists():raise ValueError('Public Home module is missing.')
    if int(m[1])>=999999999:raise ValueError('Release number exhausted.')
    next_release='%09d'%(int(m[1])+1)
    for asset in ('script.js','community-home.js'):
        pattern=r'(src=["\'](?:/static/)?'+re.escape(asset)+r')(?:\?[^"\']*)?(["\'])'
        index,n=re.subn(pattern,lambda x:x[1]+'?v=copyright-checker-v1'+x[2],index)
        if n!=1:raise ValueError('Cannot locate '+asset+' in index.html.')
    index,n=re.subn(r'</head>', '<link rel="stylesheet" href="copyright-checker-v1.css?v=1"></head>',index,count=1,flags=re.I)
    if n!=1:raise ValueError('Missing </head>.')
    index,n=re.subn(r'(<script\s+src=["\'](?:/static/)?script\.js(?:\?[^"\']*)?["\'])',r'<script src="copyright-checker-v1.js?v=1"></script>\1',index,count=1)
    if n!=1:raise ValueError('Missing main script.')
    payload=(ROOT/'scripts/copyright_checker_v1.diff').read_text()
    payload=''.join(' \n' if line=='~\n' else line for line in payload.splitlines(keepends=True))
    payload=payload.replace("-RELEASE = '000000023'","-"+m[0]).replace("+RELEASE = '000000024'","+RELEASE = '"+next_release+"'")
    payload=rebase_main_script(payload)
    run(['diff','--quiet','--','static/index.html'])
    run(['diff','--cached','--quiet','--','static/index.html'])
    run(['apply','--check','--index','-'],input=payload,text=True)
    run(['apply','--index','-'],input=payload,text=True)
    html.write_text(index);run(['add','--','static/index.html'])
    print('Copyright Checker V1.1 compatibility fix installed. Release '+next_release+'; data target unchanged (000000011). Changes staged.')
if __name__=='__main__':
    try:main()
    except (ValueError,OSError,subprocess.CalledProcessError) as exc:
        print('Installation stopped:',exc,file=sys.stderr);sys.exit(1)
