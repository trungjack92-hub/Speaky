"""Bounded vocabulary-first orchestration, without provider or database dependencies."""
FIELDS=('topics_pending','chunk_pending','extraction_pending','pending','blocked')
FLAG='vocabulary_full_scan_v32'
METHOD='independent_full_scan_v32'

def remaining(info):
    return sum(int(info[k]) for k in FIELDS)

def text_ready(info):
    return remaining(info)==0 and info['components']['vocabulary']['status']=='ready'

def complete_vocabulary(load_info,group,chunks,coverage,comparisons):
    # A stage may have valid partial additions; retry only when progress was
    # persisted. Never loop on a failed/unchanged provider response.
    for field,run,max_passes in (
        ('topics_pending',group,2),('chunk_pending',chunks,2),
        ('extraction_pending',coverage,3),('pending',comparisons,2),
    ):
        for _ in range(max_passes):
            before=load_info()
            if not before[field]:break
            try:out=run()
            except Exception as exc:
                print('Vocabulary-first pipeline:',field,type(exc).__name__,flush=True)
                return load_info()
            after=load_info()
            if not after[field]:break
            # Coverage can add valid phrases while its estimated gap is unchanged.
            if not (after[field]<before[field] or (field=='extraction_pending' and out.get('added',0)>0)):
                return after
        if load_info()[field]:return load_info()
    # Every stage must still pass after the others. No art for invalid text.
    return load_info()
