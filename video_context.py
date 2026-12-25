"""Turn web-search annotations into safe, attributed text for the Overview tab."""
from urllib.parse import urlsplit


def get(obj, key, default=None):
    return obj.get(key, default) if isinstance(obj, dict) else getattr(obj, key, default)


def safe_url(value):
    if not isinstance(value, str) or len(value) > 2048 or any(c.isspace() for c in value):
        return None
    try:
        u = urlsplit(value)
        if u.scheme == 'https' and u.hostname and not u.username and not u.password:
            return value
    except ValueError:
        pass
    return None


def extract(response):
    # Only actual provider URL-citation annotations count as sources. Never turn
    # guessed URLs in model prose into links. Text is rendered as text, not HTML.
    blocks = []
    if get(response, 'status') != 'completed':
        return blocks
    searched = any(get(item, 'type') == 'web_search_call' and get(item,'status') == 'completed'
                   for item in get(response, 'output', []) or [])
    if not searched:
        return blocks
    for item in get(response, 'output', []) or []:
        if get(item, 'type') != 'message':
            continue
        for part in get(item, 'content', []) or []:
            text = get(part, 'text')
            if get(part,'type') != 'output_text' or not isinstance(text,str) or not text.strip() or len(text)>6000:
                continue
            citations = []
            seen = set()
            for annotation in get(part, 'annotations', []) or []:
                if get(annotation,'type') != 'url_citation':
                    continue
                url = safe_url(get(annotation,'url'))
                end = get(annotation,'end_index')
                if not url or type(end) is not int or not 0 <= end <= len(text) or (url,end) in seen:
                    continue
                seen.add((url,end))
                title = get(annotation,'title')
                citations.append({'url':url, 'title':title[:200] if isinstance(title,str) and title.strip() else urlsplit(url).hostname,
                                  'end':end})
            if citations:
                blocks.append({'text':text,'citations':sorted(citations,key=lambda c:c['end'])})
    return blocks[:4]
