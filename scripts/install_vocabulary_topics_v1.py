"""Install targeted integration into the current Speaky Web checkout."""
from pathlib import Path
import re
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
def once(text, old, new):
    if text.count(old) != 1:
        raise ValueError('Unexpected source anchor: '+old[:100])
    return text.replace(old,new,1)

def update_main(s):
    if 'def admin_vocabulary_topics(' in s:
        return s
    s = once(s,'def youtube_vocabulary_chunks(entries, segments, limit=30):',
             'import vocabulary_topics\nYOUTUBE_VOCABULARY_GUIDE += "\\n" + vocabulary_topics.GUIDE\n\ndef youtube_vocabulary_chunks(entries, segments, limit=30):')
    anchor = "@app.get('/api/admin/lesson-upgrade')"
    route = """@app.post('/api/admin/lesson-upgrade/lesson/{key}/vocabulary-topics')
def admin_vocabulary_topics(key: str, request: Request, lang: str = 'vi'):
    _require_upgrade_admin(request)
    return vocabulary_topics.upgrade(key,lang,db_for=db_for,lock=youtube_vocabulary_lock,
        ground=youtube_vocabulary_chunks,client=OpenAI,thinking_guide=YOUTUBE_THINKING_GUIDE,
        thinking_shape=YOUTUBE_THINKING_SHAPE,backup=smart_upgrade.backup,public_access=PUBLIC_ACCESS)


"""
    s = once(s,anchor,route+anchor)
    anchor = 'changed+=smart_upgrade.propagate(public,latest,youtube_thinking_ready,apply_youtube_thinking)'
    s = once(s,anchor,anchor+'\n                changed+=int(vocabulary_topics.propagate(public,latest))')
    return s

def update_js(s):
    if 'const topicGroups=new Map();' in s:
        return s
    start = s.index('function youtubeVocabulary(host, data, words) {')
    end = s.index('\n// Cache each selected answer',start)
    body=s[start:end]
    body=once(body," const featured = el('section', null, 'youtube-vocab-group');\n const more = el('section', null, 'youtube-vocab-group');",
        """ const groupHost=el('div',null,'youtube-vocab-topics');
 const topicGroups=new Map();
 const groupLabel=word=>typeof word.topic_group==='string'&&word.topic_group.trim()?word.topic_group.trim():(vi?'Chưa phân nhóm':'Not grouped yet');
 function topicGroup(word){
  const label=groupLabel(word),key=label.toLocaleLowerCase();
  if(!topicGroups.has(key)){
   const section=el('section',null,'youtube-vocab-group');
   section.append(el('h3',label));groupHost.append(section);topicGroups.set(key,section);
  }
  const section=topicGroups.get(key);
  const rank=Number.isInteger(word.topic_group_order)&&word.topic_group_order>0?word.topic_group_order:100;
  section.dataset.topicRank=String(Math.min(Number(section.dataset.topicRank||100),rank));
  return section;
 }""")
    body=once(body,' host.append(tools, featured, more, empty);',""" const categorize=el('button',vi?'Phân nhóm & bổ sung từ vựng':'Group & enrich vocabulary');
 categorize.type='button';categorize.hidden=true;
 const topicStatus=el('small',null,'youtube-vocab-update-status');
 topicStatus.setAttribute('role','status');
 tools.append(categorize,topicStatus);
 host.append(tools,groupHost,empty);""")
    body=once(body,"  featured.replaceChildren(el('h3',vi?'Cụm nên học trước':'Learn these chunks first'));\n  more.replaceChildren(el('h3',vi?'Các cụm / từ khác':'More chunks and words'));",
        "  groupHost.replaceChildren();topicGroups.clear();")
    body=once(body,'const group=index<3?featured:more;','const group=topicGroup(word);')
    body=once(body,'word.study_form,word.category,word.thinking?.ordinary','word.study_form,word.category,groupLabel(word),word.thinking?.ordinary')
    body=once(body,'  expand.hidden=!data.history_id',"""  for(const section of [...topicGroups.values()].sort((a,b)=>Number(a.dataset.topicRank)-Number(b.dataset.topicRank)))groupHost.append(section);
  categorize.hidden=!adminUpgrade||(words.length>0&&words.every(w=>typeof w.topic_group==='string'&&w.topic_group.trim()));
  expand.hidden=!data.history_id""")
    body=once(body,'  featured.hidden=!items.some(item=>item.group===featured&&!item.card.hidden);\n  more.hidden=!items.some(item=>item.group===more&&!item.card.hidden);\n  empty.hidden=!featured.hidden||!more.hidden;',
        '  for(const group of topicGroups.values())group.hidden=!items.some(item=>item.group===group&&!item.card.hidden);\n  empty.hidden=items.some(item=>!item.card.hidden);')
    body=once(body,' enrich.onclick=()=>fillThinking(false);',""" categorize.onclick=async()=>{
  if(!adminUpgrade||updating||categorize.disabled||expand.disabled||enrich.disabled)return;
  updating=true;categorize.disabled=expand.disabled=enrich.disabled=true;
  topicStatus.textContent=vi?'Đang phân nhóm từ phụ đề đã lưu…':'Grouping saved captions…';
  try{
   const response=await speakyFetch('/api/admin/lesson-upgrade/lesson/'+encodeURIComponent(data.history_id)+'/vocabulary-topics?lang='+(vi?'vi':'en'),{method:'POST'});
   const result=await response.json();
   if(!response.ok||!Array.isArray(result.vocabulary))throw Error(result.detail||'Vocabulary grouping failed.');
   const updated=result.vocabulary.filter(x=>x&&typeof x.phrase==='string');
   words.splice(0,words.length,...updated);
   data.analysis=data.analysis||{};data.analysis.vocabulary=updated;
   if(host.isConnected){draw();topicStatus.textContent=vi?'Đã phân nhóm '+updated.length+' cụm.':'Grouped '+updated.length+' expressions.';}
  }catch(e){topicStatus.textContent=e.message;}
  finally{updating=false;categorize.disabled=expand.disabled=enrich.disabled=false;}
 };
 enrich.onclick=()=>fillThinking(false);""")
    return s[:start]+body+s[end:]

def update_html(s):
    if 'hub-vocabulary-topics-v1.css' in s:
        return s
    if 'hub-transcript-split-v1.css' not in s:
        raise ValueError('Install Transcript & Vocabulary Split View V1.1 first.')
    s=once(s,'</head>','<link rel="stylesheet" href="hub-vocabulary-topics-v1.css?v=1">\n</head>')
    s,n=re.subn(r'(src=["\'](?:/static/)?script\.js)(?:\?[^"\']*)?(["\'])',r'\1?v=vocab-topics-v1\2',s)
    if n!=1:
        raise ValueError('Could not locate script.js cache version.')
    return s

def main():
    files={ROOT/'main.py':update_main,ROOT/'static/script.js':update_js,ROOT/'static/index.html':update_html}
    old={p:p.read_text() for p in files}
    new={p:f(old[p]) for p,f in files.items()}
    if new[ROOT/'main.py']!=old[ROOT/'main.py']:
        release=ROOT/'lesson_versions.py'
        old[release]=release.read_text()
        new[release],n=re.subn(r"(?m)^RELEASE = '(\d{9})'$",lambda m:"RELEASE = '%09d'"%(int(m.group(1))+1),old[release])
        if n!=1: raise ValueError('Could not locate 9-digit release code.')
    compile(new[ROOT/'main.py'],'main.py','exec')
    with tempfile.TemporaryDirectory() as d:
        path=Path(d)/'script.js';path.write_text(new[ROOT/'static/script.js'])
        subprocess.run(['node','--check',str(path)],check=True)
    if any(p.read_text()!=v for p,v in old.items()):
        raise ValueError('Source changed while preparing installation.')
    for p,t in new.items():
        if t!=old[p]:p.write_text(t)
    print('Speaky semantic vocabulary groups installed. Existing lesson data unchanged.')

if __name__=='__main__':
    main()
