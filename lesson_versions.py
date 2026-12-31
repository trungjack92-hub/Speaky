"""Server-owned release manifest. Display codes never replace database IDs.

Every release gets a nine-digit code. A data-affecting release updates the
required component manifest; a UI-only release can advance RELEASE without
raising DATA_TARGET. Never infer new data generation from a UI deployment.
"""
import hashlib
import math
import re
from semantic_vocabulary_v2 import missing as missing_topics, is_extra
from visual_word_building import reviewed_v4, hidden_duplicate
import vocabulary_quality_v42 as quality
import vocabulary_chunks_v52 as chunks
import vocabulary_extraction_v53 as extraction
import smart_vocabulary_selection_v1 as selection_v1
import visual_meaning_v60 as meaning_visual
from visual_word_building_v4 import duplicate_target

RELEASE = '000000041'
DATA_TARGET = '000000016'
TOPICS_TARGET = '000000004'
COMPARISON_TARGET = '000000002'
LEGACY = '000000000'
BASELINE = '000000001'
STAMP = '_speaky_verified_data_version'
ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'


def lesson_code(key):
    # 9-character deterministic display reference; not a security token or key.
    number = int.from_bytes(hashlib.sha256(str(key).encode()).digest(), 'big') % (36 ** 9)
    digits = []
    for _ in range(9):
        number, rem = divmod(number, 36)
        digits.append(ALPHABET[rem])
    return ''.join(reversed(digits))


def stored_version(data):
    value=data.get(STAMP) if isinstance(data,dict) else None
    return value if isinstance(value,str) and re.fullmatch(r'[0-9]{9}',value) and LEGACY<=value<=DATA_TARGET else LEGACY


def _finite(value):
    try: return type(value) in (int,float) and math.isfinite(value)
    except OverflowError: return False


def _text(value):
    return isinstance(value,str) and bool(value.strip())


def inspect_video(key,data,grounded,complete,detailed=None):
    """Report structural readiness, not semantic transcript accuracy.

    Current upgrade can fill source-grounded comparisons only. Other missing
    fields are review items. Legacy caption provenance is informational only.
    """
    data=data if isinstance(data,dict) else {}
    a=data.get('analysis') if isinstance(data.get('analysis'),dict) else {}
    cues=data.get('segments') if isinstance(data.get('segments'),list) else []
    words=a.get('vocabulary')
    start,end=data.get('clip_start'),data.get('clip_end')
    timed=bool(cues and _finite(start) and _finite(end) and 0<=start<end)
    last=start if timed else 0
    ids=set()
    if timed:
        for cue in cues:
            if not isinstance(cue,dict):timed=False;break
            left,right=cue.get('start'),cue.get('end')
            ident=cue.get('id')
            if not (_finite(left) and _finite(right) and start<=left<right<=end and left>=last-0.001 and _text(cue.get('text')) and isinstance(ident,(str,int)) and str(ident) not in ids):
                timed=False;break
            last=right;ids.add(str(ident))
    translations=a.get('segment_translations')
    translated={str(x.get('id')) for x in translations if isinstance(x,dict) and _text(x.get('translation'))} if isinstance(translations,list) else set()
    captions_ready=timed and isinstance(translations,list) and ids==translated and len(translations)==len(ids)
    overview=a.get('overview') if isinstance(a.get('overview'),dict) else {}
    overview_ready=_text(overview.get('summary')) and _text(overview.get('takeaway'))
    grammar=a.get('grammar');grammar_ready=isinstance(grammar,list) and all(isinstance(x,dict) for x in grammar)
    vocab_valid=isinstance(words,list) and all(isinstance(w,dict) and _text(w.get('phrase')) for w in words)
    primary=[w for w in words if not chunks.displayed_parent(w,words) and not is_extra(w) and not hidden_duplicate(w,words) and not duplicate_target(w,words)] if vocab_valid else []
    known={w['phrase'] for w in grounded(primary,cues,limit=None)} if primary and cues else set()
    missing=[w['phrase'] for w in primary if not selection_v1.basic(w) and w['phrase'] in known and not complete(w.get('thinking'),w['phrase'])] if vocab_valid else []
    blocked=[w['phrase'] for w in primary if w['phrase'] not in known] if vocab_valid else []
    vocab_ready=vocab_valid and bool(cues) and not missing and not blocked
    components={}
    def component(name,ready,target=BASELINE,reason='',status=None):
        components[name]={'version':target if ready else LEGACY,'target':target,'status':status or ('ready' if ready else 'review'),'reason':reason if not ready else ''}
    component('overview',overview_ready,reason='missing_overview')
    component('captions',captions_ready,reason='captions_need_review')
    if captions_ready and data.get('transcript_source')!='gemini_audio':
        components['captions']['note']='legacy_source'
    component('listening_lab',timed,RELEASE,reason='missing_valid_timing',status='runtime' if timed else 'review')
    component('vocabulary',vocab_ready,COMPARISON_TARGET,reason='ungrounded_vocabulary' if blocked else 'missing_comparisons' if missing else 'missing_vocabulary',status='update' if missing and not blocked else None)
    if detailed and vocab_valid:
        components['vocabulary']['optional_missing']=len({w['phrase'] for w in primary if not selection_v1.basic(w) and w['phrase'] in known and complete(w.get('thinking'),w['phrase']) and not detailed(w.get('thinking'),w['phrase'])})
    topics_pending=0 if vocab_valid and not words else missing_topics(words if vocab_valid else [])
    topics_ready=vocab_valid and bool(cues) and topics_pending==0
    component('vocabulary_topics',topics_ready,TOPICS_TARGET,reason='contextual_classification_required',
              status='update' if cues and not topics_ready else None)
    quality_pending=0
    extraction_pending=extraction.pending(data) if vocab_valid else 0
    component('vocabulary_extraction',extraction_pending==0,DATA_TARGET,reason='vocabulary_coverage_required',status='update' if extraction_pending else None)
    coverage=meaning_visual.coverage_summary(words if vocab_valid else [])
    image_pending=coverage['pending']
    visual_pending=quality_pending+image_pending
    component('vocabulary_quality',vocab_valid and quality_pending==0,DATA_TARGET,
              reason='vocabulary_learning_value_review_required',status='update' if quality_pending else None)
    component('visual_building',vocab_valid and visual_pending==0,DATA_TARGET,
              reason='direct_meaning_and_anatomy_review_required',status='optional' if vocab_valid and visual_pending else None)
    components['visual_building']['optional_missing']=visual_pending
    chunk_pending=chunks.pending(words) if vocab_valid else 0
    component('vocabulary_chunks',vocab_valid and chunk_pending==0,DATA_TARGET,reason='long_vocabulary_review_required',status='update' if chunk_pending else None)
    component('grammar',grammar_ready,reason='missing_grammar')
    component('discussion',True,RELEASE,status='runtime')
    ready=all(x['status'] in ('ready','runtime','optional') for x in components.values())
    version=stored_version(data)
    return {'lesson_code':lesson_code(key),'data_version':version,'release_code':RELEASE,'target_version':DATA_TARGET,
            'components':components,'ready':ready,'pending':len(set(missing)),'blocked':len(set(blocked)),
            'topics_pending':topics_pending,'quality_pending':quality_pending,'extraction_pending':extraction_pending,'vocabulary_count':extraction.display_count(data),'vocabulary_suggested':extraction.target(data),'visual_pending':visual_pending+chunk_pending,'image_pending':visual_pending,'visual_coverage':coverage,'chunk_pending':chunk_pending,'status':'current' if ready and version==DATA_TARGET else 'update' if ready or missing or chunk_pending or extraction_pending or (cues and topics_pending) else 'review'}


def stamp_if_ready(data,info):
    if info['ready'] and stored_version(data)!=DATA_TARGET:
        data[STAMP]=DATA_TARGET
        return True
    return False


def summary(info):
    return {k:info[k] for k in ('lesson_code','data_version','release_code','target_version','status','components')}
