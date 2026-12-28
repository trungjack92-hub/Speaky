"""Share the published lesson's learning tabs without a separate member filter.

This does not change source permissions, publication state, or transcript access.
"""
from copy import deepcopy
import copyright_checker_v1 as v1

STAMP='member_learning_sync_v23'
# These are dedicated caption payloads, not ordinary source phrases/examples on cards.
PRIVATE_KEYS={'transcript','segments','segment_translations','captions','dialogue',
              'listening_lab','listening','raw_transcript','raw_captions','answer_coaching',
              'expression_coaching','visual_archive_v60'}

def _copy_learning(value):
    if isinstance(value,dict):
        return {k:_copy_learning(v) for k,v in value.items() if k not in PRIVATE_KEYS}
    if isinstance(value,list):return [_copy_learning(v) for v in value]
    return deepcopy(value)

def learning(data):
    a=data.get('analysis')
    if not isinstance(a,dict):a={}
    # Keep original order and all grouping, quality and artwork metadata. The
    # ordinary renderer already uses these same fields in the administrator view.
    return {k:_copy_learning(a[k]) if isinstance(a.get(k),list) else [] for k in ('vocabulary','grammar')}

def public_cards(data,mode):
    return learning(data)['vocabulary'] if mode=='embed_only' else []

def needs_upgrade(data):
    return bool(v1.source('YouTube',data)[1] and data.get(STAMP)!=1)

def mark(data):
    if not needs_upgrade(data):return False
    data[STAMP]=1
    return True

def same_source(source,target):
    sid=v1.source('YouTube',source)[1]
    return bool(sid and sid==v1.source('YouTube',target)[1] and
              source.get('clip_start')==target.get('clip_start') and
              source.get('clip_end')==target.get('clip_end') and
              source.get('segments')==target.get('segments') and
              source.get('transcript')==target.get('transcript'))

def sync(source,target):
    """Only explicit upgrade may mirror same-source admin lesson to publication.
    Caller backs up the previous snapshot before writing.
    """
    if not same_source(source,target):return False
    a=source.get('analysis');b=target.get('analysis')
    if not isinstance(a,dict) or not isinstance(b,dict):return False
    changed=False
    for key in ('vocabulary','grammar'):
        if isinstance(a.get(key),list) and a[key]!=b.get(key):
            b[key]=deepcopy(a[key]);changed=True
    return changed
