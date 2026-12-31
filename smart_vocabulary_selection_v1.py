"""Conservative learning-value selection before comparison repair and image spend.

Only filter new candidates; never remove or rewrite previously stored cards.
No scores, CEFR word blacklist, external service or extra AI request.
"""
import re
import unicodedata

FLAG = "smart_vocabulary_selection_v1_enabled"
FIELD = "smart_vocabulary_selection_v1"
ROUTE = "study_route"

# Exact, teacher-rejected routine utterances (not their individual words).
# Never block all short phrases, all common words, or whole grammatical types.
_BASIC = frozenset((
    "i wanna fight", "i want to fight", "they always win", "learn to love",
    "so cold", "another love", "sing a song", "take you somewhere",
    "always win", "we always win", "you always win", "they always won",
    "singing a song", "sang a song", "sing songs", "take me somewhere",
    "take someone somewhere", "learned to love", "learn how to love",
    "very cold", "it's so cold",
))
_TEXT_ONLY = frozenset(("another heart",))

GUIDE = """SMART VOCABULARY SELECTION V1 (overrides earlier quantity targets):
Choose the learning targets BEFORE writing any translations, examples,
comparisons or planning pictures. Target practical Intermediate–Advanced
English: reusable idioms, phrasal verbs, meaningful collocations, precise domain
descriptions and genuinely interesting native phrasing. This is NOT a CEFR
word blacklist: everyday words in a non-obvious combination (pull it off,
get over it, make up for it) can be excellent learning targets.
Omit routine transparent statements, basic literal combinations, elementary
adjective/intensifier pairs, obvious compositional noun phrases and repeated
lyrics. For example omit i wanna fight, they always win, learn to love,
so cold, another love, sing a song and take you somewhere as routine stand-alone
learning targets. Never turn a lyric fragment into a fake conventional idiom.
A figurative source-specific phrase is only worth keeping if its contextual
meaning or usage genuinely teaches something transferable; otherwise omit it.
Do not force a synonym comparison where no meaningful difference exists. An
alternative that is more advanced than a trivial source phrase does not make
the trivial source phrase a useful target. Do not replace source wording with
that alternative or add words not actually in the captions.
First decide omit, text, or visual. Return only valuable, distinct grounded
items; for each new item include study_route: "text" (images would add little)
or "visual" (a direct object/action or faithful contextual visual contrast
would materially clarify meaning). Do not choose visual merely because an
object or action can be drawn. Abstract expressions may be visual only if
the exact meaning can be conveyed directly, without relying on captions.
Existing visual QA remains mandatory for every image. Do not output scores
or server certification markers. Quantity is never a minimum: zero useful
items is valid after a genuine full-caption review. If you exhaust the
valuable phrases, report exhaustion rather than padding with basic items.
Examples above are selection guidance, never additional source material."""


def normalize(value):
    if not isinstance(value, str):
        return ""
    value = unicodedata.normalize("NFKC", value).casefold().replace("’", "'").replace("‘", "'")
    return " ".join(re.findall(r"[^\W_]+(?:'[^\W_]+)*", value, flags=re.UNICODE))


def basic(word):
    return isinstance(word, dict) and normalize(word.get("phrase")) in _BASIC


def text_decision(word):
    marker = word.get(FIELD) if isinstance(word, dict) else None
    return isinstance(marker, dict) and type(marker.get("version")) is int and marker["version"] == 1 and marker.get("route") == "text"


def no_new_art(word):
    if not isinstance(word, dict):
        return False
    if basic(word) or normalize(word.get("phrase")) in _TEXT_ONLY:
        return True
    return text_decision(word)


def select_new(word):
    """Call ONLY on new grounded candidate rows, never on stored vocabulary."""
    if not isinstance(word, dict) or not normalize(word.get("phrase")) or basic(word):
        return None
    clean = dict(word)
    route = clean.pop(ROUTE, None)
    # AI cannot certify QA, inject asset descriptors, or impersonate the
    # server's selection decision. Existing cards never pass through here.
    for key in (FIELD, "visual_building", "visual_meaning_v60", "visual_review", "visual_archive_v60"):
        clean.pop(key, None)
    if route == "skip":
        return None
    if route == "text" or normalize(clean.get("phrase")) in _TEXT_ONLY:
        clean[FIELD] = {"version": 1, "route": "text"}
    # Missing/unknown route is backward-compatible; V6.4 still reviews it.
    return clean


def filter_new(rows, limit=None):
    result = []
    if limit is not None and limit <= 0:
        return result
    for row in rows:
        selected = select_new(row)
        if selected is not None:
            result.append(selected)
            if limit is not None and len(result) >= limit:
                break
    return result
