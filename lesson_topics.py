"""Controlled public lesson topics. Legacy classification uses saved metadata, never AI calls."""
import re
import unicodedata

TOPICS = ("General", "Food & Drink", "Travel", "News", "Sports", "Music", "Technology",
          "Workplace", "Australian English", "Daily Life", "Entertainment", "Business", "Science", "Podcasts")
KEYWORDS = {
    "Food & Drink": r"food|cook(?:ing)?|recipe|restaurant|coffee|cafe|meal|cuisine|ẩm thực|nấu ăn|món ăn|cà phê",
    "Travel": r"travel|tourism|tourist|holiday|airport|hotel|du lịch|sân bay|khách sạn",
    "News": r"news|current affairs|breaking news|7news|9news|tin tức|thời sự|bản tin",
    "Sports": r"sports?|football|soccer|cricket|tennis|world cup|match|athlete|basketball|thể thao|bóng đá|thi đấu",
    "Music": r"music|song|lyrics|vevo|singer|album|âm nhạc|bài hát|lời bài hát|ca sĩ",
    "Technology": r"technology|software|artificial intelligence|robotics|spacex|starship|rocket(?:ry)?|computer|công nghệ|trí tuệ nhân tạo|tên lửa",
    "Workplace": r"workplace|office|job interview|coworker|colleague|work meeting|công sở|đồng nghiệp|phỏng vấn xin việc",
    "Australian English": r"australian english|aussie slang|australian slang|tiếng anh úc",
    "Daily Life": r"daily life|daily routine|everyday life|shopping|family|đời sống|hàng ngày|hằng ngày|gia đình|mua sắm",
    "Entertainment": r"entertainment|movie|film|cinema|comedy|giải trí|điện ảnh|phim",
    "Business": r"business|finance|stock market|investment|economy|kinh doanh|tài chính|kinh tế|đầu tư",
    "Podcasts": r"podcasts?|podcast interview",
    "Science": r"science|physics|chemistry|biology|astronomy|spacecraft|khoa học|vật lý|hóa học|sinh học",
}

def clean_topics(values):
    if not isinstance(values, list):
        return []
    clean = list(dict.fromkeys(v for v in values if isinstance(v,str) and v in TOPICS))
    specific = [v for v in clean if v != "General"]
    return (specific or clean)[:3]

def suggested_topics(title, data, legacy="General"):
    data = data if isinstance(data,dict) else {}
    analysis = data.get("analysis")
    analysis = analysis if isinstance(analysis,dict) else {}
    ai = clean_topics(analysis.get("community_topics"))
    if ai and ai != ["General"]:
        return clean_topics([legacy,*ai]) or ["General"]
    overview = analysis.get("overview")
    overview = overview if isinstance(overview,dict) else {}
    tags = overview.get("topics")
    tags = tags if isinstance(tags,list) else []
    text = unicodedata.normalize("NFC"," ".join(str(x)[:2000] for x in
        [title,data.get("lesson_topic",""),analysis.get("title",""),overview.get("summary",""),*tags[:20]])).casefold()
    matches = [name for name,pattern in KEYWORDS.items() if re.search(r"(?<!\w)(?:"+pattern+r")(?!\w)",text)]
    return clean_topics([legacy,*matches]) or ["General"]
