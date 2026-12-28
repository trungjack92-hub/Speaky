"""Single-pass textual lesson certification. Image generation is an explicit option."""
import vocabulary_extraction_v53 as extraction
import vocabulary_quality_v42 as quality
import vocabulary_chunks_v52 as chunks

GUIDE = """
FINAL LESSON QUALITY CHECK (performed in this same response):
Select useful, distinct source-grounded vocabulary across the ENTIRE selection.
Suggested counts are NOT minimums. Never invent or pad. Before returning, rescan
all clear captions, add any genuinely useful missing short units, and verify
the comparisons and thematic labels for every selected item.
Also return vocabulary_coverage: {"checked_ids": [all clear supplied caption IDs],
"exhausted": true or false}. Set exhausted=true only when you actually reviewed
every clear caption and no further useful distinct unit is missing from your
returned vocabulary. Do not set true just because the suggested count was met
or because a response length or item limit was reached. Exclude uncertain/empty
captions from checked_ids. If you keep a phrase longer than six words, it must
be a genuine indivisible reusable expression (not routine dialogue); include
chunk_keep_reason with a short explanation of why splitting loses the meaning.
Otherwise select its shorter meaningful independent chunks in the vocabulary.
Do not return server version markers, image metadata, or visual certification.
"""

def normalized_entries(entries):
    return {quality.norm(w['phrase']) for w in entries if quality.eligible(w)}


def initial_coverage(data, review, raw_entries, limit=35):
    """Trust neither a target count nor an unvalidated AI version marker.

    Accept explicit exhaustion only after checking the reviewed caption IDs and
    the actual grounded, retained vocabulary. The existing legacy upgrade
    understands the same server-generated exhaustion marker.
    """
    data['vocabulary_initial_scan_v3']=True
    if not isinstance(review,dict) or review.get('exhausted') is not True:
        return False
    captions=extraction.captions(data)
    ids=[str(c.get('id')) for c in captions]
    checked=review.get('checked_ids')
    if not ids or len(set(ids))!=len(ids) or not isinstance(checked,list):
        return False
    if any(type(x) not in (str,int) for x in checked) or sorted(map(str,checked))!=sorted(ids):
        return False
    entries=quality.words(data)
    if not isinstance(raw_entries,list) or len(raw_entries)>=limit:
        # A capped/truncated response is not evidence of exhaustion.
        return False
    if any(not quality.eligible(w) for w in raw_entries):
        return False
    retained=normalized_entries(entries)
    if not retained or any(not ({quality.norm(w['phrase']), quality.norm(w.get('source_phrase',''))} & retained) for w in raw_entries):
        return False
    count=extraction.display_count(data)
    if not count:
        return False
    data[extraction.STAMP]={'fingerprint':extraction.fingerprint(data),
                            'exhausted':True,'count':count,
                            'phrases':sorted(retained),'method':'initial_full_scan_v3'}
    return True


def initial_chunks(data,ground):
    """Use the same long-chunk validator as explicit legacy upgrades.

    Only a justified keep of a grounded idiom/pattern/spoken expression is
    accepted. Ambiguous long clauses remain review items, not false passes.
    """
    entries=quality.words(data)
    plans={}
    for w in entries:
        if not isinstance(w,dict):continue
        reason=w.pop('chunk_keep_reason',None)
        # Never accept a marker or art supplied by the initial text model.
        w.pop(chunks.FIELD,None)
        w.pop('visual_meaning_v60',None)
        w.pop('visual_building',None)
        if not chunks.candidate(w,entries):continue
        if (w.get('category') in ('Idiom','Sentence pattern','Spoken expression')
            and isinstance(reason,str) and 12<=len(reason.strip())<=500
            and ground([w],data['segments'],limit=None)):
            plan=chunks.validate({'decision':'keep'},w,entries,data['segments'],ground)
            if plan:plans[quality.signature(w)]=plan
    return chunks.apply(data,plans)
