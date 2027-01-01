"""Structured semantic decomposition gate for actual model planning responses.

A single model call plans semantics and images. Structural validation is not a
substitute for actual image QA or proof of linguistic correctness.
"""
from types import SimpleNamespace
import json
from smart_vocabulary_selection_v1 import normalize

REVISION=1
# Unillustrated grammatical glue may sit between otherwise meaningful spans.
_GLUE={"a","an","the","of","to","at","in","on","for","and","or","with","by","from","is","are","was","were","be","been","being","it","that","this","my","your","his","her","their","our"}
GUIDE="""SEMANTIC DECOMPOSITION V6.6 — mandatory BEFORE choosing an illustration method. For EVERY multiword target, first identify 2–3 ordered meaning-bearing spans in the actual phrase, even if you think it is an inseparable idiom. Reject mechanical splitting and literal mistranslation. In addition to the usual item fields return semantic_decomposition:{status:'composable'|'inseparable',parts:[{source:'exact contiguous span of target',label:'short teachable cue',sense:'what this span means here',visual_cue:'a concrete independent visual cue or why it cannot be depicted faithfully',usable:true|false}],reason:'specific pedagogical explanation'}. Choose spans in source order, non-overlapping, not the whole phrase repeated; preserve every meaning-bearing word including negation, not every grammatical connector. Keep each sense and visual cue brief (one sentence). Keep particles with a meaningful contextual cue, e.g. source on, label on me (taking responsibility for the bill), never an object above a roof. For an actually composable target all 2–3 parts must be usable; method MUST be composition, equation mode and precisely those part labels in order followed by the complete target. For an inseparable target at least one attempted span must be genuinely unusable, and fewer than two independently teachable parts should remain; give a phrase-specific reason why separating them would destroy or mislead meaning. Only then may you select direct, process, contrast or text-only. Do not use 'abstract', 'hard to visualize', 'idiom', or a generic conversation as a substitute for this analysis. An independent concrete cue may differ from the video context if it explains the same sense. Example none of my business: none of (zero things from a defined set, not refusing an invitation) + my business (matters that concern me, not a company) = a person deliberately respecting the privacy of somebody else's private matter, not mere boredom or refusing to participate. One indivisible single word needs no decomposition. In the bounded zero-image recovery pass only, when the six-plan budget is already filled, a composable candidate can return decision none with semantic_decomposition.deferred=true and a specific lower-priority explanation. That is not a claim that it is inseparable. All other non-composition decisions must pass the same gate. No extra planning call is required for this audit."""


def required(word):
    return len(normalize(word.get('phrase','')).split())>=2


def _text(x,size):
    return x.strip()[:size] if isinstance(x,str) else ''


def _labels(raw,word):
    if raw.get('decision')=='none':return []
    old=word.get('old_visual',word.get('visual_building'))
    old_tiles=old.get('tiles',[]) if isinstance(old,dict) else []
    if not isinstance(old_tiles,list):return None
    if raw.get('decision')=='keep':
        return [t.get('label','') for t in old_tiles if isinstance(t,dict)]
    tiles=raw.get('tiles')
    if not isinstance(tiles,list):return None
    labels=[]
    for t in tiles:
        if not isinstance(t,dict):return None
        i=t.get('old_tile')
        if i is not None:
            if type(i) is not int or not 1<=i<=len(old_tiles) or not isinstance(old_tiles[i-1],dict):return None
            labels.append(old_tiles[i-1].get('label',''))
        else:labels.append(t.get('label',''))
    return labels


def audit(raw,word,*,allow_deferred=False):
    """Return bounded normalized semantic evidence, or None if malformed.

    For composition, source spans are ordered/non-overlapping and component
    labels match the actual panel sequence. Fallback cannot claim two usable
    independent components and then choose one image instead.
    """
    if not isinstance(raw,dict):return None
    a=raw.get('semantic_decomposition')
    if not isinstance(a,dict):return None
    status=a.get('status');reason=_text(a.get('reason'),400);parts=a.get('parts')
    if status not in ('composable','inseparable') or len(reason)<20 or not isinstance(parts,list) or not 2<=len(parts)<=3:return None
    phrase=normalize(word.get('phrase','')).split();pos=0;clean=[];seen=set();covered=set()
    for p in parts:
        if not isinstance(p,dict) or type(p.get('usable')) is not bool:return None
        source=_text(p.get('source'),120);label=_text(p.get('label'),120);sense=_text(p.get('sense'),200);cue=_text(p.get('visual_cue'),350)
        tokens=normalize(source).split();ident=normalize(label)
        if not tokens or len(tokens)>=len(phrase) or not ident or not sense or not cue or ident in seen:return None
        ix=next((i for i in range(pos,len(phrase)-len(tokens)+1) if phrase[i:i+len(tokens)]==tokens),None)
        if ix is None:return None
        pos=ix+len(tokens);covered.update(range(ix,pos));seen.add(ident)
        clean.append(dict(source=source,label=label,sense=sense,visual_cue=cue,usable=p['usable']))
    usable=sum(p['usable'] for p in clean);decision=raw.get('decision');method=raw.get('method')
    deferred=a.get('deferred') is True
    if status=='composable':
        if usable!=len(clean) or any(token not in _GLUE and i not in covered for i,token in enumerate(phrase)):return None
        if deferred:
            if not allow_deferred or decision!='none' or method!='text_only':return None
        else:
            if method!='composition' or decision not in ('replace','keep'):return None
            labels=_labels(raw,word)
            if labels is None or len(labels)!=len(clean)+1 or [normalize(x) for x in labels[:-1]]!=[normalize(p['label']) for p in clean]:return None
            if decision=='replace' and raw.get('mode')!='equation':return None
            if decision=='keep' and raw.get('target_index')!=len(labels):return None
    elif deferred or usable>=2 or method=='composition':return None
    result={'revision':REVISION,'status':status,'parts':clean,'reason':reason}
    if deferred:result['deferred']=True
    return result


def gate_response(response,task):
    """Filter model outputs at the provider boundary before normal validation.

    This is used by the real planning path for ordinary and recovery jobs.
    New cached plans are in a separate namespace. Invalid rows remain pending;
    no image request is made for them, and no extra paid retry is introduced.
    """
    if getattr(response,'status',None) not in ('completed','incomplete'):return response
    try:body=json.loads(response.output_text)
    except (ValueError,TypeError,AttributeError):return response
    if not isinstance(body,dict) or not isinstance(body.get('items'),list):return response
    inputs={x['id']:x for x in task.get('items',[]) if isinstance(x,dict) and type(x.get('id')) is int}
    # Only valid preliminary replacement plans count toward the recovery cap.
    cap=task.get('max_plans',6)
    rows=body['items'];seen=set();accepted=[];deferred=[]
    for row in rows:
        if not isinstance(row,dict) or type(row.get('id')) is not int or row['id'] not in inputs or row['id'] in seen:continue
        seen.add(row['id']);word=inputs[row['id']]
        if not required(word):accepted.append(row);continue
        checked=audit(row,word,allow_deferred=task.get('coverage_recovery') is True)
        if checked is None:continue
        row={**row,'semantic_decomposition':checked}
        if checked.get('deferred'):deferred.append(row)
        else:accepted.append(row)
    if task.get('coverage_recovery') is True and type(cap) is int and cap>0 and sum(x.get('decision')=='replace' for x in accepted)>=cap:
        accepted.extend(deferred)
    return SimpleNamespace(status=response.status,output_text=json.dumps({**body,'items':accepted},ensure_ascii=False))
