"""Approved semantic scenes for useful abstract expressions.

No video likeness or fabricated source event. The complete unit is taught
with a fictional everyday situation; captions remain separate HTML text.
"""
from visual_word_building_v2 import canonical

_STORIES={
    'stop doubting yourself': (
        'stop doubting yourself','ngừng nghi ngờ khả năng của bản thân',
        'stop questioning your own ability','overcoming self doubt',
        'before and after public speaking hesitation',
        'One horizontal photographic diptych without a white divider or arrows. The same fictional adult in the same outfit at a small lecture venue: first hesitating backstage, worried face and hunched posture while holding notes; then stepping toward the microphone with relaxed determined posture, ready to speak despite uncertainty. Clearly show face and body language in both moments.'),
    'believe in yourself': (
        'believe in yourself','tin tưởng vào khả năng của bản thân',
        'trust your own abilities','confidence in your own ability',
        'determined indoor climbing attempt',
        'A fictional adult on an indoor climbing wall wearing a harness, looking up at the next reachable hold and reaching for it with calm determined confidence. Show the face, purposeful action and body posture clearly. Not a victory celebration; show belief while attempting the challenge.'),
    'no excuse': (
        'no excuse','không có lý do chính đáng để biện minh',
        'no valid justification','acknowledging responsibility without excuses',
        'owning spilled coffee mistake',
        'A fictional office worker has carelessly spilled coffee across shared paperwork. They face a colleague, acknowledge their own mistake with an apologetic expression and open hand gesture, and begin cleaning with a towel. The colleague listens calmly. The scene signals accepting responsibility rather than making excuses. No text.'),
}
_ALIASES={
    'stop doubting yourself':'stop doubting yourself',
    'believing in yourself':'believe in yourself',
    'believe in yourself':'believe in yourself',
    'start believing in yourself':'believe in yourself',
    'start believing in yourself more':'believe in yourself',
    "there's just no excuse":'no excuse',
    'there is just no excuse':'no excuse',
    "there's no excuse":'no excuse',
    'there is no excuse':'no excuse',
    'no excuse':'no excuse',
}

def should_revisit(word,meta):
    return meta.get('priority')=='core' or canonical(word['phrase']) in _ALIASES

def fixed_plan(word):
    key=_ALIASES.get(canonical(word['phrase']))
    if not key:return None
    label,vi,en,sense,variant,scene=_STORIES[key]
    return {'decision':'replace','priority':'core','reason':'A clear everyday story conveys the whole reusable expression.',
            'mode':'single','tiles':[dict(label=label,vi=vi,en=en,sense=sense,variant=variant,scene=scene)]}

def wide_scene(tile):
    # Also give newly planned before/after scenes enough space when the AI
    # uses a different key. Never split a single story into grammatical tiles.
    return 'before and after' in canonical(tile.get('variant','')) or 'diptych' in canonical(tile.get('scene','')) or 'before-after' in canonical(tile.get('scene',''))
