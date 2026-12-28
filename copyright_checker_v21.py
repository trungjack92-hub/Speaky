"""Reviewed independent grammar and overview projection. No source caption fields."""
import json,math,time
from fastapi import HTTPException
import copyright_checker_v1 as v1
import copyright_checker_v2 as v2

STAMP='copyright_candidates_v21'

def sections(data):
    a=data.get('analysis')
    if not isinstance(a,dict):return []
    out=[]
    source=v2.tokens(data.get('transcript') or ' '.join(str(s.get('text','')) for s in (data.get('segments') or []) if isinstance(s,dict)))
    grams={tuple(source[i:i+7]) for i in range(len(source)-6)}
    def clean(value,n):
        s=v2.text(value,n)
        # Block obvious copied contiguous source wording, even inside examples.
        # Human review is still necessary; this is not a legal safe harbour.
        t=v2.tokens(s)
        if len(t)>=7 and any(tuple(t[j:j+7]) in grams for j in range(len(t)-6)):
            return ''
        return s
    overview=a.get('overview')
    if isinstance(overview,dict):
        item={k:clean(overview.get(k),900) for k in ('summary','takeaway')}
        if all(item.values()):out.append({'kind':'overview','id':v2.digest(['overview',item]),'card':item})
    for row in a['grammar'] if isinstance(a.get('grammar'),list) else []:
        if not isinstance(row,dict):continue
        item={k:clean(row.get(k),n) for k,n in [('title',180),('pattern',200),('explanation',800),('example',350)]}
        if not item['pattern'] or not item['explanation'] or not item['example']:continue
        item['title']=item['title'] or item['pattern']
        examples=row.get('examples')
        if isinstance(examples,list):item['examples']=[x for e in examples[:5] if (x:=clean(e,350))]
        out.append({'kind':'grammar','id':v2.digest(['grammar',item]),'card':item})
    return list({x['id']:x for x in out}.values())

def revision(data):
    return v2.digest([v2.revision(data),sections(data)])

def needs_upgrade(data):
    return bool(v1.source('YouTube',data)[0] and data.get(STAMP)!=revision(data))

def mark(data):
    if not v1.source('YouTube',data)[0]:return False
    val=revision(data)
    if data.get(STAMP)==val:return False
    data[STAMP]=val
    return True

def init(conn):
    conn.execute("""CREATE TABLE IF NOT EXISTS copyright_section_reviews_v21(
        publication_id TEXT PRIMARY KEY,video_id TEXT NOT NULL,revision TEXT NOT NULL,
        selection TEXT NOT NULL,evidence TEXT NOT NULL,actor TEXT NOT NULL,reviewed_at REAL NOT NULL)""")

def reviewed(conn,key,data):
    init(conn)
    row=conn.execute('SELECT video_id,revision,selection FROM copyright_section_reviews_v21 WHERE publication_id=?',(key,)).fetchone()
    if not row or row[0]!=v1.source('YouTube',data)[1] or row[1]!=revision(data):return []
    pick=set(json.loads(row[2]))
    return [x for x in sections(data) if x['id'] in pick]

def save(conn,key,data,ids,evidence,confirmed,actor,expected):
    init(conn)
    if expected!=revision(data):raise HTTPException(409,'Lesson changed. Reload and review again.')
    if not ids:
        conn.execute('DELETE FROM copyright_section_reviews_v21 WHERE publication_id=?',(key,));return
    allowed={x['id'] for x in sections(data)}
    if len(ids)>100 or len(ids)!=len(set(ids)) or not set(ids)<=allowed:raise HTTPException(422,'Invalid grammar or overview selection.')
    if not confirmed or not 8<=len(evidence.strip())<=2000:raise HTTPException(422,'Confirm independent content and record the lawful basis.')
    vid=v1.source('YouTube',data)[1]
    if not vid:raise HTTPException(422,'YouTube video only.')
    conn.execute('INSERT OR REPLACE INTO copyright_section_reviews_v21 VALUES(?,?,?,?,?,?,?)',
                 (key,vid,expected,json.dumps(ids),evidence.strip(),actor,time.time()))

def project(conn,key,kind,title,data,mode,info):
    result=v2.projection(conn,key,kind,title,data,mode,info)
    if mode!='embed_only':return result
    p=result['data']
    p.pop('vocabulary',None)
    from copyright_auto_review_v22 import public_cards,public_sections,current
    words=public_cards(conn,key,data,mode)
    # Preserve existing approved V2 IDs, derive grouping and timings at delivery.
    a={'vocabulary':words,'grammar':[]}
    for w in words:
        w['topic_group']=w.get('category') or 'Vocabulary'
        w.setdefault('context','')
        w.setdefault('example','')
    for item in public_sections(conn,key,data):
        if item['kind']=='overview':a['overview']=item['card']
        else:a['grammar'].append(item['card'])
    payload={**p,'analysis':a,'segments':data.get('segments',[])}
    payload=v2.member_view(payload,'member')
    start,end=data.get('clip_start'),data.get('clip_end')
    if all(type(x) in (int,float) and math.isfinite(x) for x in (start,end)) and 0<=start<end:
        payload.update(clip_start=start,clip_end=end,duration=end-start)
    payload.update(title=str(title or 'YouTube')[:300],reviewed_lesson=True,discussion_publication=key,ai_review_complete=current(conn,key,data) is not None)
    # Do not provide a local history_id or import raw data into the member DB.
    result['data']=payload
    return result
