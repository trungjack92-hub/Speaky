"""Context-gated teacher examples and component-label validation for V6.5.

The normal planner handles other phrases. Examples are visual plans, not
approved images. Every new image still goes through the existing vision QA.
"""
from smart_vocabulary_selection_v1 import normalize

# Using exact targets and sense cues avoids applying a literal reading to a
# different meaning merely because a few words in the phrase overlap.
EXAMPLES = {
    'pile of rubbish': {
        'cues': (), 'labels': (('a pile','pile'), ('rubbish',)),
        'target': 'a heap of discarded waste',
        'tiles': (
            ('a pile','một đống','a heap of objects','Uneven heap of clean folded cardboard boxes on a warm neutral studio background, clearly piled on top of each other, no waste.','heap of clean cardboard boxes'),
            ('rubbish','rác','discarded waste','Several distinct discarded crumpled papers, crushed cans and plastic bottles scattered apart on a warm neutral studio background, not stacked.','scattered discarded objects'),
            ('','một đống rác','a heap of discarded waste','The same kinds of discarded paper, cans and bottles clearly heaped together into one pile on a warm neutral studio background.','discarded objects heaped together'),
        ),
    },
    'massive operation': {
        'cues': ('quy mô','rất lớn','khổng lồ','đồ sộ','large','scale','enormous','huge','massive'),
        'labels': (('massive',), ('operation','an operation')),
        'target': 'a coordinated activity of enormous scale',
        'tiles': (
            ('massive','khổng lồ','enormous in size','A gigantic cargo ship beside a tiny ordinary tugboat, wide view showing the vast difference in physical scale, no people or lettering.','enormous ship scale'),
            ('operation','hoạt động có tổ chức','coordinated activity','Three fictional staff at different preparation stations in a small organized catering kitchen, clearly coordinating separate preparation and packing tasks, not a large crowd.','small coordinated preparation workflow'),
            ('','hoạt động quy mô rất lớn','a coordinated activity of enormous scale','Wide overhead view of a huge organized catering hall, long rows of stations and hundreds of meal trays moving through coordinated preparation, packing and dispatch. Use small fictional figures with simple poses, convey both organized work and enormous scale.','large scale coordinated catering workflow'),
        ),
    },
    'behind the scenes': {
        'cues': ('hậu trường','phía sau','không được','chuẩn bị','khuất','behind','unseen','public','backstage','prepar','hidden','out of sight'),
        'labels': (('behind',), ('the scenes','scenes','a scene','a theatrical scene')),
        'target': 'unseen preparatory work behind a public-facing event',
        'tiles': (
            ('behind','ở phía sau','positioned behind something','Oblique side view of a tall freestanding opaque screen and a fictional person standing clearly behind it, visible to the viewer from the side but hidden from the front. Simple clean setting.','physical position behind a screen'),
            ('the scenes','cảnh trình diễn','the public-facing theatrical scenes','A theatre stage seen from the auditorium, actors performing in a simple illuminated stage set and silhouettes of audience members, no visible backstage area.','public stage scene'),
            ('','hoạt động hậu trường','unseen preparatory work','View from the wing behind an opaque theatre curtain: two fictional crew members quietly arrange props and check equipment, with a sliver of the lit performing area beyond the curtain. Clear separation from audience view, natural anatomy.','hidden backstage preparation'),
        ),
    },
    'seamless experience': {
        'cues': ('liền mạch','gián đoạn','trơn tru','thuận lợi','mượt mà','smooth','uninterrupted','seamless','effortless','frictionless'),
        'labels': (('seamless',), ('experience','an experience')),
        'target': 'an experience without noticeable interruptions or friction',
        'tiles': (
            ('seamless','liền mạch, không có đường nối','continuous with no seam','A single continuous piece of smooth fabric draped across a neutral surface, with uninterrupted weave and no seam or stitching; entire piece visible, natural folds.','continuous seamless fabric'),
            ('experience','trải nghiệm','an event or journey someone experiences','Fictional traveller arriving at a hotel with luggage, taking in the lobby and beginning a stay, clearly a personal travel experience, no implication of a problem or delay.','personal hotel arrival experience'),
            ('','trải nghiệm liền mạch','an uninterrupted frictionless experience','One wide continuous hotel lobby scene: a fictional traveller with luggage is greeted at reception and naturally directed by a staff member toward the open lift, room key ready on the counter and unobstructed walkway. No queue, confusion or obstacles; show smooth handover across stages in one coherent setting, no collage.','uninterrupted hotel arrival and handover'),
        ),
    },
    'none of my business': {
        'cues': ('không phải việc','không phải chuyện','không thuộc','can thiệp','không liên quan','not my concern','not my business','no concern','private matter','not my affair','not my place','does not concern','doesn t concern','none of my business'),
        'labels': (('none of','none of these'), ('my business','my personal matters')),
        'target': 'a matter that does not concern me and that I should not interfere in',
        'tiles': (
            ('none of','không một cái nào trong số đó','zero members of a specified set','A small tabletop showing a defined set of three sealed envelopes, each placed near a different recipient; a fourth fictional observer has an entirely empty mail tray, no envelope from the set. The empty tray is the emphasis; show no rejection or refusal gesture. Natural anatomy, no readable names.','zero envelopes from the defined set belong to observer'),
            ('my business','chuyện riêng của mình','my own personal matters','A fictional person calmly attends to their own private diary and personal correspondence on their own desk, private matters clearly belonging to that person, no commercial business symbols, no legible text.','person attending to their own private matters'),
            ('','không phải chuyện của tôi','not a matter I should interfere in','In a quiet shared home, two fictional adults are having a private conversation over a personal document. A third adult notices that private exchange and respectfully steps away to give them privacy, with relaxed posture and no refusal gesture. Focus on personal boundaries and deliberate noninterference rather than boredom or rejection. No text.','respecting the privacy of someone else’s personal matter'),
        ),
    },
    'on the house': {
        'cues': ('miễn phí','chi trả','nhà hàng','free','compliment','no charge','paid for','establishment'),
        'labels': (('on me','it s on me',"it's on me",'paying for someone','taking responsibility for the bill'), ('the house','restaurant establishment','the establishment')),
        'target': 'provided free of charge by the business',
        'tiles': (
            ('on me','tôi mời, tôi chịu tiền','I cover the bill','Two fictional friends at a cafe checkout, one clearly places their own payment card by the shared bill while the other keeps their wallet closed. Natural hands, focus on who pays.','one friend covers a bill'),
            ('the house','cơ sở kinh doanh, nhà hàng','the restaurant establishment','Wide view of a welcoming independent restaurant establishment, owner or manager standing at counter, tables and staff in coherent background, no logos or legible text.','restaurant as an establishment'),
            ('','nhà hàng mời miễn phí','the establishment waives the charge','A fictional restaurant manager offers a complimentary dessert to a guest and shows a bill with a clear zero amount (0.00), guest has no payment card or cash out. Nobody pays the restaurant from its own register. Focus on zero charge and the complimentary plate.','guest receives complimentary dessert with zero bill'),
        ),
    },
}


def _spec(word):
    phrase=normalize(word.get('phrase',''))
    if phrase=='a pile of rubbish':phrase='pile of rubbish'
    spec=EXAMPLES.get(phrase)
    if not spec:return None
    meaning=normalize(word.get('meaning',''))
    return spec if not spec['cues'] or any(normalize(cue) in meaning for cue in spec['cues']) else None


def components(word):
    spec=_spec(word)
    return [list(group) for group in spec['labels']] if spec else []


def labels_match(required,labels):
    # The teacher examples are exactly A + B = AB, not A + B + filler = AB.
    return len(required)==len(labels) and all(normalize(label) in {normalize(x) for x in group} for group,label in zip(required,labels))


def example(word,lang):
    spec=_spec(word)
    if not spec:return None
    tiles=[{'label':label or word['phrase'].strip(),'vi':vi,'en':en,
            'scene':scene,'sense':en,'variant':variant} for label,vi,en,scene,variant in spec['tiles']]
    return {'decision':'replace','kind':'composite','method':'composition','mode':'equation',
            'reason':'Build the exact contextual phrase from independent lexical cues and a complete final example.',
            'target_meaning':spec['target'],'evidence':[t['scene'][:300] for t in tiles],
            'target_index':len(tiles),'target_ok':True,'direct_ok':True,'contrast_ok':True,'tiles':tiles}
