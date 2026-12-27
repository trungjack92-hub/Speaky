"""YouTube metadata and explicit admin evidence. No content/licensing inference."""
import json,os,re,time
from urllib.parse import urlparse,parse_qs
from contextlib import closing
import requests
from fastapi import HTTPException
VIDEO=re.compile(r'^[A-Za-z0-9_-]{11}$')
TTL=24*60*60
ERROR_TTL=300
CC_LINK=re.compile(r'https://creativecommons\.org/licenses/by/[0-9]+\.[0-9]+/?(?![\w/])')
API='https://www.googleapis.com/youtube/v3/videos'

def video_id(value):
    if not isinstance(value,str):return None
    if VIDEO.fullmatch(value):return value
    try:
        u=urlparse(value)
        if u.scheme not in ('http','https'):return None
        host=u.hostname
        parts=u.path.strip('/').split('/')
        if host=='youtu.be':v=parts[0]
        elif host in ('youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com','youtube-nocookie.com'):
            v=parse_qs(u.query).get('v',[None])[0] if u.path=='/watch' else parts[1] if len(parts)>1 and parts[0] in ('shorts','embed','live') else None
        else:return None
        return v if isinstance(v,str) and VIDEO.fullmatch(v) else None
    except (ValueError,TypeError):return None

def source(kind,data):
    if kind!='YouTube' or isinstance(data,dict) and data.get('media_source')=='omny':return False,None
    return True,video_id(data.get('youtube_id')) or video_id(data.get('youtube_url')) if isinstance(data,dict) else None

def init(conn):
    conn.execute("""CREATE TABLE IF NOT EXISTS youtube_copyright_checks_v1(
        video_id TEXT PRIMARY KEY,checked_at REAL NOT NULL,state TEXT NOT NULL,
        license TEXT,embeddable INTEGER,privacy TEXT,title TEXT,channel TEXT)""")
    conn.execute("""CREATE TABLE IF NOT EXISTS youtube_copyright_permissions_v1(
        video_id TEXT PRIMARY KEY,basis TEXT NOT NULL,evidence TEXT NOT NULL,
        attribution TEXT NOT NULL,verified_at REAL NOT NULL,verified_by TEXT NOT NULL)""")
    conn.execute("""CREATE TABLE IF NOT EXISTS youtube_copyright_audit_v1(
        video_id TEXT NOT NULL,action TEXT NOT NULL,basis TEXT,evidence TEXT,
        attribution TEXT,actor TEXT NOT NULL,created REAL NOT NULL)""")

def read(conn,vid):
    init(conn)
    row=conn.execute('SELECT checked_at,state,license,embeddable,privacy,title,channel FROM youtube_copyright_checks_v1 WHERE video_id=?',(vid,)).fetchone()
    permission=conn.execute('SELECT basis,evidence,attribution,verified_at,verified_by FROM youtube_copyright_permissions_v1 WHERE video_id=?',(vid,)).fetchone()
    info=dict(zip(('checked_at','state','license','embeddable','privacy','title','channel'),row)) if row else {'state':'unchecked','checked_at':0,'license':None,'embeddable':None,'privacy':None,'title':None,'channel':None}
    info['video_id']=vid
    info['embeddable']=None if info['embeddable'] is None else bool(info['embeddable'])
    info['fresh']=bool(info['state']=='ok' and 0<=time.time()-info['checked_at']<TTL)
    info['permission']=dict(zip(('basis','evidence','attribution','verified_at','verified_by'),permission)) if permission else None
    info['scope']=scope(info)
    return info

def scope(info):
    if not info['fresh'] or info['privacy']!='public':return 'unavailable'
    if not info['embeddable']:return 'link_only'
    p=info.get('permission')
    if not p or info['license'] not in ('youtube','creativeCommon'):return 'embed_only'
    if p['basis']=='cc_by' and info['license']!='creativeCommon':return 'embed_only'
    return 'full' if p['basis'] in ('cc_by','written_permission','own_content') else 'embed_only'

def _fetch(vid):
    key=os.getenv('YOUTUBE_DATA_API_KEY','').strip()
    if not key:return ('not_configured',None,None,None,None,None)
    try:
        response=requests.get(API,params={'part':'status,snippet','id':vid,'fields':'items(id,status(license,embeddable,privacyStatus),snippet(title,channelTitle))','key':key},timeout=8)
        if response.status_code!=200:return ('api_error',None,None,None,None,None)
        items=response.json().get('items',[])
        row=next((x for x in items if isinstance(x,dict) and x.get('id')==vid),None)
        if not row:return ('not_found',None,None,None,None,None)
        status=row.get('status') or {};snippet=row.get('snippet') or {}
        license=status.get('license');embed=status.get('embeddable');privacy=status.get('privacyStatus')
        if license not in ('youtube','creativeCommon') or type(embed) is not bool or privacy not in ('public','unlisted','private'):
            return ('api_error',None,None,None,None,None)
        title=snippet.get('title');channel=snippet.get('channelTitle')
        return ('ok',license,int(embed),privacy,title[:300] if isinstance(title,str) else '',channel[:200] if isinstance(channel,str) else '')
    except Exception:
        # Provider exception bodies can contain the API key. Never expose or log them.
        return ('api_error',None,None,None,None,None)

def ensure(catalog_db,vid,force=False):
    if not video_id(vid) or not VIDEO.fullmatch(vid):raise HTTPException(422,'Invalid YouTube video ID')
    with closing(catalog_db()) as conn,conn:
        init(conn)
        conn.execute("DELETE FROM youtube_copyright_checks_v1 WHERE checked_at<?",(time.time()-29*86400,))
        old=read(conn,vid)
    age=time.time()-old['checked_at']
    if not force and 0<=age<(TTL if old['state']=='ok' else ERROR_TTL):return old
    values=_fetch(vid)
    with closing(catalog_db()) as conn,conn:
        init(conn)
        conn.execute('INSERT OR REPLACE INTO youtube_copyright_checks_v1 VALUES(?,?,?,?,?,?,?,?)',(vid,time.time(),*values))
        return read(conn,vid)

def review(catalog_db,vid,actor,basis,evidence,attribution,confirmed):
    if not VIDEO.fullmatch(vid):raise HTTPException(422,'Invalid YouTube video ID')
    if basis not in ('restricted','cc_by','written_permission','own_content'):raise HTTPException(422,'Invalid basis')
    if basis!='restricted':
        if not confirmed or not isinstance(evidence,str) or not 8<=len(evidence.strip())<=2000 or not isinstance(attribution,str) or not 3<=len(attribution.strip())<=500:
            raise HTTPException(422,'Document the permission, attribution and confirm the full publication scope.')
        info=ensure(catalog_db,vid,force=True)
        if not info['fresh'] or info['privacy']!='public' or not info['embeddable']:
            raise HTTPException(409,'A current public, embeddable video check is required.')
        if basis=='cc_by' and info['license']!='creativeCommon':raise HTTPException(409,'YouTube does not report a Creative Commons license.')
        if basis=='cc_by' and not CC_LINK.search(attribution):raise HTTPException(422,'Include the applicable Creative Commons BY license URL in public attribution.')
    with closing(catalog_db()) as conn,conn:
        init(conn)
        if basis=='restricted':
            conn.execute('DELETE FROM youtube_copyright_permissions_v1 WHERE video_id=?',(vid,))
            evidence=attribution=''
        else:
            conn.execute('INSERT OR REPLACE INTO youtube_copyright_permissions_v1 VALUES(?,?,?,?,?,?)',(vid,basis,evidence.strip(),attribution.strip(),time.time(),actor))
        conn.execute('INSERT INTO youtube_copyright_audit_v1 VALUES(?,?,?,?,?,?,?)',(vid,'revoke' if basis=='restricted' else 'confirm',basis,evidence,attribution,actor,time.time()))
        return read(conn,vid)

def policy(conn,kind,data):
    applies,vid=source(kind,data)
    if not applies:return 'not_applicable',None
    if not vid:return 'unavailable',None
    info=read(conn,vid)
    return info['scope'],info

def refresh_for(catalog_db,kind,data,force=False):
    applies,vid=source(kind,data)
    if applies and vid:return ensure(catalog_db,vid,force=force)
    return None

def preview(kind,title,data,scope,info):
    # Strict allowlist. No caption, AI analysis, raw notes, audio, history ID,
    # evidence, timestamps, files or arbitrary source URLs ever cross this path.
    vid=info['video_id'] if info and scope in ('embed_only','link_only') else None
    return {'kind':kind,'title':str(title or 'YouTube')[:300],'restricted_preview':True,
            'data':{'youtube_id':vid,'youtube_url':'https://www.youtube.com/watch?v='+vid if vid else None,
                    'can_embed':scope=='embed_only'}}

def public_attribution(info):
    if not info or info['scope']!='full':return None
    license_url=CC_LINK.search(info['permission']['attribution']) if info['permission']['basis']=='cc_by' else None
    return {'creator':info['channel'] or '', 'title':info['title'] or '',
            'source':'https://www.youtube.com/watch?v='+info['video_id'],
            'basis':'Creative Commons (CC BY)' if info['permission']['basis']=='cc_by' else 'Permission recorded by administrator',
            'credit':info['permission']['attribution'], 'license_url':license_url.group() if license_url else None, 'changes':'English-learning analysis and translations'}

def imported_allowed(catalog_db,personal_db,owner,key,refresh=False):
    with closing(personal_db(owner)) as db:
        if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='community_imports'").fetchone():return True
        refs=db.execute('SELECT publication_id,revision FROM community_imports WHERE lesson_id=?',(key,)).fetchall()
        if not refs:return True
        row=db.execute('SELECT kind,data FROM lessons WHERE id=?',(key,)).fetchone()
    if not row:return True
    try:
        applies,vid=source(row[0],json.loads(row[1]))
    except (ValueError,TypeError):return False
    if not applies:return True
    if refresh and vid:ensure(catalog_db,vid)
    with closing(catalog_db()) as cat,cat:
        if not cat.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='public_lessons'").fetchone():return False
        for pid,rev in refs:
            current=cat.execute("SELECT kind,data FROM public_lessons WHERE id=? AND revision=? AND status='approved'",(pid,rev)).fetchone()
            if current:
                try:
                    data=json.loads(current[1]);_,source_vid=source(current[0],data)
                    if source_vid==vid and policy(cat,current[0],data)[0]=='full':return True
                except (ValueError,TypeError):pass
    return False

def imported_youtube(personal_db,owner,key):
    with closing(personal_db(owner)) as conn:
        if not conn.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='community_imports'").fetchone():return False
        if not conn.execute("SELECT 1 FROM community_imports WHERE lesson_id=?",(key,)).fetchone():return False
        row=conn.execute("SELECT kind,data FROM lessons WHERE id=?",(key,)).fetchone()
    if not row:return False
    try:return source(row[0],json.loads(row[1]))[0]
    except (ValueError,TypeError):return True
