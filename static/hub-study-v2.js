/* Additive learning shell: native media, tabs, ads and Discussion are never moved or replaced. */
(()=>{
'use strict';
const D=document, W=window, host=D.getElementById('workspace');
if(!host||W.SpeakyHubStudy)return;
const vi=()=>D.documentElement.lang.toLowerCase().startsWith('vi');
const t=(a,b)=>vi()?a:b;
const enabled=()=>D.body.classList.contains('speaky-hub-ui');
const make=(tag,cls,txt)=>{const n=D.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
const button=(txt,fn,cls='hub-study-button')=>{const b=make('button',cls,txt);b.type='button';b.addEventListener('click',fn);return b};
const statuses=['new','learning','done'];
const statusText=s=>({new:t('Chưa học','Not started'),learning:t('Đang học','In progress'),done:t('Đã học','Completed')})[s]||'';
const translations={'General':'Khác','Food & Drink':'Ẩm thực','Travel':'Du lịch','News':'Tin tức','Sports':'Thể thao','Music':'Âm nhạc','Technology':'Công nghệ','Workplace':'Công việc','Australian English':'Tiếng Anh Úc','Daily Life':'Đời sống','Entertainment':'Giải trí','Business':'Kinh doanh','Science':'Khoa học','Podcasts':'Podcast'};
const topicLabel=x=>vi()?(translations[x]||x):x;
const topics=x=>Array.isArray(x)?x.filter(v=>typeof v==='string'&&v.trim()):[];
function key(id){const auth=W.SpeakyAuth, role=auth?.role?.(), account=auth?.accountKey?.();if(!role||role==='guest'||!account||!id)return null;return 'speaky.study.v2:'+JSON.stringify([role,account,String(id)]);}
function read(id){const k=key(id);try{const r=k?JSON.parse(localStorage.getItem(k)||'null'):null;return {status:statuses.includes(r?.status)?r.status:'new',done:Array.isArray(r?.done)?r.done.filter(x=>typeof x==='string'):[],note:typeof r?.note==='string'?r.note:'',last:typeof r?.last==='string'?r.last:''};}catch{return {status:'new',done:[],note:'',last:''}}}
function write(id,state){const k=key(id);if(!k)return false;try{localStorage.setItem(k,JSON.stringify(state));return true}catch{return false}}
function tabKey(b){const s=b.textContent.trim();return ({'Phụ đề':'Transcript','Từ vựng':'Vocabulary','Từ / cụm từ':'Vocabulary','Tổng quan':'Overview','Ngữ pháp':'Grammar','Hỏi & đáp':'Q&A','Bài học':'Lesson'})[s]||s}
function tabLabel(b){const k=tabKey(b);return vi()?({'Overview':'Tổng quan','Transcript':'Transcript','Vocabulary':'Từ / cụm từ','Grammar':'Ngữ pháp','Listening Lab':'Listening Lab','Q&A':'Hỏi & đáp','Mindmap':'Mindmap'})[k]||b.textContent.trim():b.textContent.trim()}
let current=null;
function cleanup(){if(!current)return;const c=current;current=null;c.header.remove();c.rail.remove();c.creator.classList.remove('hub-study-creator','hub-source-closed');c.out.classList.remove('hub-study-result');host.classList.remove('hub-study-layout');}
function mount(out,data){
  if(!out||out.parentElement!==host||!data)return;
  const creator=Array.from(host.children).find(n=>n!==out&&n.querySelector(':scope > .youtube-clip-media'));
  const nav=out.querySelector(':scope > .result-tabs');
  if(!creator||!nav||!nav.children.length)return;
  cleanup();
  const tabButtons=Array.from(nav.querySelectorAll('button'));
  if(!tabButtons.length)return;
  const names=tabButtons.map(tabKey);
  const id=data.history_id|| (data.discussion_publication?'public:'+data.discussion_publication:null);
  const state=read(id), accountKey=key(id), canSave=Boolean(accountKey);
  const header=make('section','hub-study-heading');
  const back=button(t('← Quay lại thư viện','← Back to library'),()=>{const b=D.getElementById('topHistory')||D.querySelector('#modes [data-mode="History"]');if(b&&!b.disabled&&!b.hidden)b.click()},'hub-study-back');
  const crumb=make('div','hub-study-kicker',[...topics(data.analysis?.community_topics).map(topicLabel), data.media_source==='omny'?'Podcast':'Video'].join(' · '));
  const title=make('h1','hub-study-title',data.title||data.media_title||out.querySelector('.result-heading > p')?.textContent||t('Bài học','Lesson'));
  const summary=data.analysis?.overview?.summary;
  const headBody=make('div','hub-study-head-body');headBody.append(crumb,title);
  if(typeof summary==='string'&&summary.trim())headBody.append(make('p','hub-study-summary',summary));
  const headTools=make('div','hub-study-head-tools');
  const status=make('select','hub-study-status');status.setAttribute('aria-label',t('Trạng thái bài học','Lesson status'));
  for(const v of statuses){const o=make('option','',statusText(v));o.value=v;status.append(o)}status.disabled=!canSave;
  const source=button(t('Nguồn & công cụ','Source & tools'),()=>{const closed=creator.classList.toggle('hub-source-closed');source.setAttribute('aria-expanded',String(!closed))});
  source.setAttribute('aria-expanded','false');
  headTools.append(status,source);header.append(back,headBody,headTools);
  const rail=make('aside','hub-study-rail');
  const progress=make('section','hub-study-card');progress.append(make('h3','',t('Tiến độ bài học','Lesson progress')));
  const ring=make('div','hub-study-ring');ring.setAttribute('role','progressbar');ring.setAttribute('aria-label',t('Tiến độ bài học','Lesson progress'));ring.setAttribute('aria-valuemin','0');ring.setAttribute('aria-valuemax','100');
  const inside=make('div','hub-study-ring-inner'), pct=make('strong','', '0%');inside.append(pct,make('small','',t('Hoàn thành','Complete')));ring.append(inside);progress.append(ring);
  const checklist=make('div','hub-study-checklist'), checks=[];
  tabButtons.forEach((b,i)=>{const row=make('div','hub-study-check-row');const open=button(tabLabel(b),()=>b.click(),'hub-study-tab-link');const cb=make('input');cb.type='checkbox';cb.disabled=!canSave;cb.setAttribute('aria-label',t('Đánh dấu đã học: ','Mark complete: ')+tabLabel(b));cb.addEventListener('change',()=>{const set=new Set(state.done);cb.checked?set.add(names[i]):set.delete(names[i]);state.done=[...set];state.status=names.every(k=>set.has(k))?'done':set.size?'learning':'new';save();render()});checks.push(cb);row.append(open,cb);checklist.append(row)});
  const resume=button(t('Tiếp tục luyện tập','Resume practice'),()=>{const b=tabButtons.find(b=>tabKey(b)===state.last)||tabButtons.find(b=>!state.done.includes(tabKey(b)))||tabButtons[0];b?.click()});
  const mark=button(t('Đánh dấu tab đã học','Mark current tab complete'),()=>{const i=tabButtons.findIndex(b=>b.classList.contains('active'));if(i>=0){checks[i].checked=true;checks[i].dispatchEvent(new Event('change'))}});mark.disabled=!canSave;
  progress.append(checklist,resume,mark);
  const notes=make('section','hub-study-card');notes.append(make('h3','',t('Ghi chú cá nhân','Personal notes')));const note=make('textarea');note.rows=5;note.maxLength=20000;note.placeholder=t('Cụm từ muốn nhớ, lỗi thường gặp, kế hoạch ôn lại…','Expressions, common mistakes and review plans…');note.value=state.note;note.disabled=!canSave;note.setAttribute('aria-label',t('Ghi chú cá nhân','Personal notes'));
  const hint=make('small','hub-study-hint',canSave?t('Lưu trên trình duyệt này.','Saved in this browser.'):t('Đăng nhập và lưu bài để ghi chú tiến độ.','Sign in and save a lesson to track progress.'));
  function save(){if(key(id)!==accountKey){hint.textContent=t('Tài khoản đã đổi; mở lại bài học.','Account changed; reopen the lesson.');return}if(!write(id,state)&&canSave)hint.textContent=t('Không thể lưu trên trình duyệt này.','Could not save in this browser.');else if(canSave)hint.textContent=t('Đã lưu trên trình duyệt này.','Saved in this browser.')}
  note.addEventListener('input',()=>{state.note=note.value;save()});notes.append(note,hint);
  const info=make('section','hub-study-card');info.append(make('h3','',t('Thông tin','Information')));const count=Array.isArray(data.analysis?.vocabulary)?data.analysis.vocabulary.filter(x=>typeof x?.phrase==='string').length:null;
  if(count!==null)info.append(make('p','',count+t(' cụm từ',' expressions')));
  if(Array.isArray(data.segments))info.append(make('p','',data.segments.length+t(' dòng phụ đề',' transcript lines')));
  // Reuse only the source identifier from the existing video data; no requests.
  if(/^[\w-]{11}$/.test(data.youtube_id||'')){const link=make('a','',t('Mở nguồn gốc','Open original'));link.href='https://www.youtube.com/watch?v='+data.youtube_id;link.target='_blank';link.rel='noopener noreferrer';info.append(link)}
  rail.append(progress,notes,info);
  function render(){const n=names.filter(k=>state.done.includes(k)).length, p=Math.round(100*n/names.length);pct.textContent=p+'%';ring.style.setProperty('--hub-progress',p+'%');ring.setAttribute('aria-valuenow',String(p));status.value=state.status;checks.forEach((c,i)=>c.checked=state.done.includes(names[i]));}
  status.addEventListener('change',()=>{state.status=status.value;if(state.status==='done')state.done=[...names];else if(state.status==='new')state.done=[];else if(names.every(k=>state.done.includes(k)))state.done=[];save();render()});
  // Do not trigger native tab actions automatically on load. Resume is explicit.
  tabButtons.forEach(b=>b.addEventListener('click',()=>{if(!enabled()||!canSave)return;state.last=tabKey(b);if(state.status==='new')state.status='learning';save();render()}));
  creator.classList.add('hub-study-creator','hub-source-closed');out.classList.add('hub-study-result');
  host.prepend(header);host.append(rail);host.classList.add('hub-study-layout');
  current={out,creator,header,rail};render();
}
function libraryFilters(list,tools,reset){
  const container=make('div','hub-study-library-filters');
  const topic=make('select'),status=make('select');topic.setAttribute('aria-label',t('Category','Category'));status.setAttribute('aria-label',t('Trạng thái học','Study status'));
  function opt(select,v,label){const o=make('option','',label);o.value=v;select.append(o)}
  opt(topic,'',t('Tất cả category','All categories'));
  const values=[...new Set(list.flatMap(x=>topics(x.topics)))].sort((a,b)=>topicLabel(a).localeCompare(topicLabel(b)));
  for(const v of values)opt(topic,v,topicLabel(v));
  opt(status,'',t('Tất cả trạng thái','All statuses'));for(const v of statuses)opt(status,v,statusText(v));
  // History progress is only available for supported saved media lessons.
  opt(status,'na',t('Chưa có theo dõi','Not tracked'));
  container.append(topic,status);tools.append(container);
  topic.addEventListener('change',reset);status.addEventListener('change',reset);
  return x=>!enabled()||((!topic.value||topics(x.topics).includes(topic.value))&&(!status.value||((x.kind==='YouTube'&&key(x.id))?read(x.id).status:'na')===status.value));
}
function decorateHistory(info,x){if(x.kind!=='YouTube'||!key(x.id))return;const s=read(x.id).status;const badge=make('span','hub-study-history-status hub-status-'+s,statusText(s));info.append(badge)}
W.SpeakyHubStudy={mount,libraryFilters,decorateHistory};
if(typeof W.showResults==='function'){
 const original=W.showResults;
 W.showResults=function(...args){const result=original.apply(this,args);try{mount(result,args[0])}catch(e){cleanup();console.warn('Learning Hub layout unavailable',e)}return result};
}
// Clear our nodes if native code changes mode or begins a different lesson.
new MutationObserver(()=>{if(current&&(!current.out.isConnected||current.out.parentElement!==host))cleanup()}).observe(host,{childList:true});
})();
