"""Conservative publication projection, independent from the private lesson.
A heuristic is a review aid, not a finding of copyright permission.
"""
import hashlib,json,re,math
from copy import deepcopy
from contextlib import closing
from fastapi import HTTPException
import copyright_checker_v1 as v1
import visual_word_building as visual
import vocabulary_chunks_v52 as chunks
import vocabulary_quality_v42 as quality
from visual_word_building_v4 import duplicate_target
from semantic_vocabulary_v2 import is_extra

STAMP='copyright_candidates_v2'
MAX_CARDS=60
TOKEN=re.compile(r"[A-Za-z]+(?:['’-][A-Za-z]+)*")
def digest(value):
    return hashlib.sha256(json.dumps(value,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()

def tokens(value):
    return [x.casefold().replace('’',"'") for x in TOKEN.findall(str(value or ''))]

def text(value,n):
    return value.strip() if isinstance(value,str) and 0<len(value.strip())<=n else ''

def candidates(data):
    words=chunks.words(data)
    if not isinstance(words,list):return []
    result=[];seen=set()
    for w in words:
        if not isinstance(w,dict) or chunks.displayed_parent(w,words) or quality.hidden(w) or is_extra(w) or duplicate_target(w,words):continue
        phrase=text(w.get('phrase'),100);meaning=text(w.get('meaning'),300)
        ts=tokens(phrase);norm=' '.join(ts)
        if not meaning or not 1<=len(ts)<=6 or '?' in phrase or norm in seen:continue
        if not re.fullmatch(r"[A-Za-z][A-Za-z0-9 '’,-]*[A-Za-z0-9]|[A-Za-z]",phrase):continue
        cat=text(w.get('category'),40)
        if cat=='Sentence pattern' and len(ts)>4:continue
        card={'phrase':phrase,'meaning':meaning,'category':cat}
        for k,n in [('example',240),('study_form',100)]:
            v=text(w.get(k),n)
            if v:card[k]=v
        thinking=w.get('thinking')
        if isinstance(thinking,dict):
            comparison={k:text(thinking.get(k),n) for k,n in [('ordinary',160),('ordinary_focus',300),('source_focus',300),('difference',600)]}
            if all(comparison.values()):card['thinking']=comparison
        # Reuse validated image descriptors; no raw URLs, prompts or source captions.
        art=w.get('visual_building')
        if visual.valid(art) and art.get('mode')!='none':
            clean={k:art[k] for k in ('version','mode')}
            if art['version']==1:clean['asset']=art['asset']
            clean['tiles']=[{k:t[k] for k in ('label','vi','en','asset') if k in t} for t in art['tiles']]
            card['visual_building']=clean
        seen.add(norm);result.append({'id':digest(card),'card':card})
    return result

def revision(data):
    return digest([v1.source('YouTube',data)[1],candidates(data),data.get('segments'),data.get('transcript')])

def needs_upgrade(data):
    return bool(v1.source('YouTube',data)[0] and data.get(STAMP)!=revision(data))

def mark(data):
    if not v1.source('YouTube',data)[0]:return False
    val=revision(data)
    if data.get(STAMP)==val:return False
    data[STAMP]=val;return True

def init(conn):
    conn.execute("""CREATE TABLE IF NOT EXISTS copyright_card_reviews_v2(
       publication_id TEXT PRIMARY KEY,video_id TEXT NOT NULL,revision TEXT NOT NULL,
       selection TEXT NOT NULL,evidence TEXT NOT NULL,actor TEXT NOT NULL, reviewed_at REAL NOT NULL)""")

def reviewed(conn,key,data):
    init(conn)
    row=conn.execute('SELECT video_id,revision,selection FROM copyright_card_reviews_v2 WHERE publication_id=?',(key,)).fetchone()
    if not row or row[0]!=v1.source('YouTube',data)[1] or row[1]!=revision(data):return []
    pick=set(json.loads(row[2]))
    return [x['card'] for x in candidates(data) if x['id'] in pick]

def check_selection(data,ids):
    all_cards={x['id']:x['card'] for x in candidates(data)}
    if len(ids)>MAX_CARDS or len(set(ids))!=len(ids) or any(i not in all_cards for i in ids):
        raise HTTPException(422,'Select up to 60 distinct current vocabulary cards.')
    # Conservative heuristic: reject contiguous selected text runs over 6 words.
    # This is not a safe-harbour threshold. Admin must review the actual content.
    source=tokens(data.get('transcript') or ' '.join(str(s.get('text','')) for s in data.get('segments',[]) if isinstance(s,dict)))
    covered=set()
    for i in ids:
        p=tokens(all_cards[i]['phrase'])
        for j in range(len(source)-len(p)+1):
            if source[j:j+len(p)]==p:covered.update(range(j,j+len(p)))
        example=tokens(all_cards[i].get('example',''))
        if len(example)>=7 and any(source[j:j+len(example)]==example for j in range(len(source)-len(example)+1)):
            raise HTTPException(422,'An example repeats source dialogue; use an independent example.')
    run=0
    for j in range(len(source)):
        run=run+1 if j in covered else 0
        if run>6:raise HTTPException(422,'Selected excerpts combine into continuous source wording. Select fewer.')
    return all_cards

def save(conn,key,data,ids,evidence,confirmed,actor,expected):
    init(conn)
    if expected!=revision(data):raise HTTPException(409,'Lesson changed. Reload and review again.')
    vid=v1.source('YouTube',data)[1]
    if not vid:raise HTTPException(422,'YouTube video only.')
    if not ids:
        conn.execute('DELETE FROM copyright_card_reviews_v2 WHERE publication_id=?',(key,));return
    if not confirmed or not 8<=len(evidence.strip())<=2000:raise HTTPException(422,'Record the basis for sharing and confirm independent examples and images.')
    check_selection(data,ids)
    import time
    conn.execute('INSERT OR REPLACE INTO copyright_card_reviews_v2 VALUES(?,?,?,?,?,?,?)',(key,vid,expected,json.dumps(ids),evidence.strip(),actor,time.time()))

def projection(conn,key,kind,title,data,mode,info):
    result=v1.preview(kind,title,data,mode,info)
    if mode=='embed_only':
        result['data']['vocabulary']=reviewed(conn,key,data)
        result['data']['source_title']=info.get('title') or title
        result['data']['source_channel']=info.get('channel') or ''
    return result

def public_cards(conn,key,data,mode):
    return reviewed(conn,key,data) if mode=='embed_only' else []

def member_view(data,role):
    """Strip caption payloads from the delivered copy; never mutate stored data."""
    if role=='admin' or not isinstance(data,dict):return data
    clean=deepcopy(data)
    # Preserve playback of vocabulary excerpts using timing only, not caption text.
    stream=[]
    for cue in data.get('segments') or []:
        if not isinstance(cue,dict):continue
        left,right=cue.get('start'),cue.get('end')
        if type(left) not in (int,float) or type(right) not in (int,float) or not math.isfinite(left) or not math.isfinite(right) or not 0<=left<right:continue
        stream.extend((t,left,right) for t in tokens(cue.get('text')))
    for w in chunks.words(clean):
        if not isinstance(w,dict):continue
        w.pop('_speaky_vocab_timing',None)
        w.pop('visual_archive_v60',None)
        terms=tokens(w.get('phrase'))
        if not terms:continue
        for j in range(len(stream)-len(terms)+1):
            span=stream[j:j+len(terms)]
            if all(a[0]==b for a,b in zip(span,terms)):
                w['_speaky_vocab_timing']={'start':span[0][1],'end':max(t[2] for t in span)}
                break
    for k in ('transcript','segments','segment_translations','captions','dialogue','listening_lab','listening','raw_transcript','raw_captions'):
        clean.pop(k,None)
    a=clean.get('analysis')
    if isinstance(a,dict):
        for k in ('dialogue','segment_translations','transcript','segments','captions','listening_lab','listening','answer_coaching','expression_coaching'):
            a.pop(k,None)
    return clean
