function speakyFetch(path,options={}){const headers=new Headers(options.headers||{});headers.set('X-Speaky-Engine',['gemini','luna'].includes(localStorage.getItem('speakyEngine'))?localStorage.getItem('speakyEngine'):'openai');return fetch(path,{...options,headers}).then(r=>window.SpeakyAuth?.observeResponse?.(r)||r);}
const $=id=>document.getElementById(id);let lang='vi',mode=window.SpeakyNavigation.initialMode(),url;const modes=['⌂ Home','▶ YouTube','💭 Say it Right','😮 Reaction','💬 Chat Room'];const original=$('workspace').innerHTML;let chosen=null;let trimOriginal=null;let historyAudio=null;let busy=false;let last=null;let saved=[];function render({fromHistory=false}={}){window.SpeakyNavigation.sync(mode,{replace:fromHistory});window.SpeakyCommunityHome?.dispose();window.SpeakyChatRoom?.setLocale(lang);document.body.classList.add('speaky-dedicated-chat');document.body.classList.toggle('community-home-page',mode==='Home');window.SpeakyListeningLab?.dispose();document.body.classList.toggle('chat-page',mode==='Chat Room');window.SpeakyDedicatedChat?.sync(mode==='Chat Room');for(const [id,target] of [['book','Vocabulary'],['topHistory','History'],['topDashboard','Dashboard']]){$(id).classList.toggle('active',mode===target);$(id).setAttribute('aria-pressed',String(mode===target));}document.body.classList.toggle('say-page',mode==='Say it Right');document.documentElement.lang=lang;$('vi').classList.toggle('active',lang==='vi');$('en').classList.toggle('active',lang==='en');$('headline').innerHTML=lang==='vi'?'Nói tự nhiên hơn,<br>tự tin hơn mỗi ngày.':'Speak naturally.<br>Sound like yourself.';$('lead').textContent=lang==='vi'?'Học tiếng Anh từ những cuộc hội thoại thực tế. Khám phá cách người bản xứ diễn đạt, từ vựng và sắc thái giao tiếp.':'Learn English from real conversations. Discover natural expressions, vocabulary and tone.';$('explore').textContent=lang==='vi'?'Khám phá tiếng Anh hằng ngày':'Explore everyday English';if(!$('modes').children.length){for(const m of modes){const b=document.createElement('button');b.type='button';b.textContent=m;b.dataset.mode=m.split(' ').slice(1).join(' ');b.onclick=()=>{if(!busy&&mode!==b.dataset.mode&&(['Home','Chat Room'].includes(b.dataset.mode)||window.SpeakyAuth.require())){mode=b.dataset.mode;render();window.scrollTo(0,0)}};$('modes').append(b)}}for(const b of $('modes').children){const selected=b.dataset.mode===mode;b.classList.toggle('active',selected);b.setAttribute('aria-pressed',String(selected));}if(mode==='Home'){window.SpeakyCommunityHome.mount($('workspace'),lang)}else if(mode==='Chat Room'){$('workspace').replaceChildren();}else if(mode==='Audio'){$('workspace').innerHTML=original;$('uploadTitle').textContent=lang==='vi'?'Tải lên audio của bạn':'Upload your audio';$('choose').textContent=lang==='vi'?'Chọn file audio':'Choose audio';$('analyse').textContent=lang==='vi'?'Phân tích audio':'Analyse audio';$('status').textContent=lang==='vi'?'Audio sẽ được gửi tới OpenAI khi bạn nhấn phân tích.':'Audio is sent to OpenAI when you start analysis.';function show(f){if(!f||busy)return;if(f.size>100000000){$('filename').textContent='File exceeds 100 MB local limit';return}if(chosen!==f||historyAudio){historyAudio=null;last=null;$('results')?.remove()}chosen=f;if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(f);$('filename').textContent=f.name;$('player').src=url;$('player').hidden=false;$('analyse').disabled=busy||f.size>25000000;trimOriginal=f;document.getElementById('audioTrim')?.dispatchEvent(new Event('trimdispose'));window.mountAudioTrim(f,$('player'),selected=>{if(!document.getElementById('audioTrim')||busy)return;if(chosen!==selected){last=null;$('results')?.remove();chosen=selected;if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(selected);$('player').src=url;$('filename').textContent=selected.name}$('analyse').disabled=selected.size>25000000;$('status').textContent=selected.size>25000000?'Select and apply a shorter clip (25 MB max)':''},lang)} $('file').onchange=e=>show(e.target.files[0]);$('drop').ondragover=e=>e.preventDefault();$('drop').ondrop=e=>{e.preventDefault();show(e.dataTransfer.files[0])};if(historyAudio){const player=$('player');$('filename').textContent=historyAudio.title;player.hidden=false;player.src=historyAudio.src;$('analyse').disabled=true;$('status').textContent=lang==='vi'?'Bài học đã lưu':'Saved lesson'}else if(chosen)show(chosen);$('player').onerror=()=>{$('status').textContent=lang==='vi'?'Không phát được audio. Hãy kiểm tra định dạng hoặc mở lại bài học.':'Audio playback failed. Check the format or reopen the lesson.'};if(last)showResults(last);$('analyse').onclick=async()=>{if(!chosen||busy||chosen.size>25000000)return;document.getElementById('audioTrim')?.dispatchEvent(new Event('trimdispose'));busy=true;const btn=$('analyse'), status=$('status'), workspace=$('workspace');btn.disabled=true;const controls=[...document.querySelectorAll('#modes button,#vi,#en,#book,#topHistory,#topDashboard,#file,#accent,#audioMode,#audioTrim button,#audioTrim input,#audioTrim select')];controls.forEach(x=>x.disabled=true);status.textContent=lang==='vi'?'Đang chuyển audio và phân tích…':'Transcribing and analysing…';$('results')?.remove();try{const form=new FormData();form.append('file',chosen);form.append('lang',lang);form.append('accent',$('accent').value);form.append('audio_mode',$('audioMode').value);const r=await speakyFetch('/api/analyse',{method:'POST',body:form});const d=await r.json();if(!r.ok)throw Error(typeof d.detail==='string'?d.detail:'Request failed');last=d;const out=showResults(d);status.textContent=lang==='vi'?'Hoàn tất':'Complete';out.scrollIntoView({behavior:'smooth'});}catch(e){status.textContent=e.message;}finally{busy=false;btn.disabled=false;controls.forEach(x=>x.disabled=false)}}}else if(mode==='Current Affairs'){showNews()}else if(mode==='YouTube'){showYouTube()}else if(mode==='Conversation'){showConversation()}else if(mode==='Grammar Practice'){showGrammar()}else if(mode==='History'){showHistory()}else if(mode==='Flashcards'||mode==='Dashboard'){showReview()}else if(mode==='Vocabulary'){showBook()}else if(mode==='Say it Right'||mode==='Reaction'||mode==='Mind Map'){showEveryday()}else{$('workspace').innerHTML='<div class="everyday-panel placeholder-panel"><h2></h2><p></p></div>';$('workspace').querySelector('h2').textContent=mode;$('workspace').querySelector('p').textContent=lang==='vi'?'Chức năng sẽ được phát triển trong giai đoạn tiếp theo.':'Coming in a later development stage.'} $('topics').replaceChildren();for(const [a,b,c] of [['💼 Workplace','Giao tiếp công sở','English at work'],['☕ Casual talk','Trò chuyện với bạn bè','Chat with friends'],['🌏 Current affairs','Tin tức và xã hội','News and society'],['💡 Express yourself','Phát triển ý tưởng','Develop your ideas']]){const d=document.createElement('div');d.className='topic';const s=document.createElement('strong');s.textContent=a;const t=document.createElement('span');t.textContent=lang==='vi'?b:c;d.append(s,t);if(a.includes('Current affairs')){d.tabIndex=0;d.setAttribute('role','button');d.onclick=()=>{if(!busy&&window.SpeakyAuth.require()){mode='Current Affairs';render();$('workspace').scrollIntoView({behavior:'smooth'})}};d.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();d.click()}}}$('topics').append(d)}}$('vi').onclick=()=>{if(!busy){lang='vi';render()}};$('en').onclick=()=>{if(!busy){lang='en';render()}};$('book').onclick=()=>{if(!busy&&mode!=='Vocabulary'&&window.SpeakyAuth.require()){mode='Vocabulary';render();window.scrollTo(0,0)}};$('topHistory').onclick=()=>{if(!busy&&mode!=='History'&&window.SpeakyAuth.require()){mode='History';render();window.scrollTo(0,0)}};$('topDashboard').onclick=()=>{if(!busy&&mode!=='Dashboard'&&window.SpeakyAuth.require()){mode='Dashboard';render();window.scrollTo(0,0)}};window.SpeakyAuth.ready.then(()=>{window.SpeakyCommunityHome.setup({navigate(target){if(busy)return false;if(!['Home','Chat Room'].includes(target)&&!window.SpeakyAuth.require())return false;if(mode!==target){mode=target;render();window.scrollTo(0,0)}return true},open:openStoredLesson,openDiscovery(selection){if(busy||window.SpeakyAuth.role()!=='admin')return;mode='YouTube';render();showYouTube(null,selection);window.scrollTo(0,0);}});window.SpeakyDedicatedChat?.bind(()=>{if(busy)return false;if(mode!=='Chat Room'){mode='Chat Room';render();window.scrollTo(0,0)}return true});window.SpeakyNavigation.listen(target=>{if(busy){window.SpeakyNavigation.sync(mode);return}if(!['Home','Chat Room'].includes(target)&&!window.SpeakyAuth.require()){mode='Home';render({fromHistory:true});return}if(mode!==target){mode=target;render({fromHistory:true});window.scrollTo(0,0)}});if(!['Home','Chat Room'].includes(mode)&&window.SpeakyAuth.role()==='guest')mode='Home';render();window.SpeakyCommunityHome.openLinkedLesson();if(window.SpeakyAuth.role()!=='guest')refreshBook()});

function el(tag,text,cls){const x=document.createElement(tag);if(text!=null)x.textContent=text;if(cls)x.className=cls;return x}
async function refreshBook(){try{const r=await speakyFetch('/api/vocabulary');if(!r.ok)throw Error();saved=await r.json();$('book').textContent='📚 Vocab · '+saved.length;if(mode==='Vocabulary')showBook()}catch(e){$('book').textContent='📚 Vocab · !'}}
function cards(host,words,book=false){host.replaceChildren();const filter=el('select');for(const c of ['All',...new Set(words.map(w=>w.category))])filter.append(el('option',c));const search=el('input');search.type='search';search.placeholder=lang==='vi'?'Tìm từ vựng…':'Search vocabulary…';search.setAttribute('aria-label','Search vocabulary');const tools=el('div',null,'word-tools');tools.append(search,filter);host.append(tools);const list=el('div',null,'word-list');host.append(list);function draw(){list.replaceChildren();for(const w of words.filter(w=>(filter.value==='All'||w.category===filter.value)&&[w.phrase,w.meaning,w.category].join(' ').toLowerCase().includes(search.value.toLowerCase()))){if(!w||typeof w.phrase!=='string')continue;const card=el('article',null,'word-card'), head=el('div',null,'word-head');head.append(el('h3',w.phrase));const speak=el('button','🔊');speak.setAttribute('aria-label','Pronunciation');speak.onclick=()=>{if(!window.speechSynthesis){alert('Speech unavailable');return}const u=new SpeechSynthesisUtterance(w.phrase);u.lang='en-AU';const v=speechSynthesis.getVoices().find(v=>v.lang==='en-AU');if(v)u.voice=v;speechSynthesis.speak(u)};const save=el('button',book?'Remove':saved.some(x=>x.phrase.toLowerCase()===w.phrase.toLowerCase())?'✓ Saved':'＋ Save');save.onclick=async()=>{save.disabled=true;try{const r=await speakyFetch(book?'/api/vocabulary?phrase='+encodeURIComponent(w.phrase):'/api/vocabulary',{method:book?'DELETE':'POST',headers:{'Content-Type':'application/json'},...(book?{}:{body:JSON.stringify(w)})});if(!r.ok)throw Error('Could not update vocabulary');await refreshBook();if(book)showBook();else save.textContent='✓ Saved'}catch(e){alert(e.message)}finally{save.disabled=false}};head.append(speak,save);const detail=el('details');detail.append(el('summary',lang==='vi'?'Ngữ cảnh & ví dụ':'Context & example'),el('p',w.context),el('div',w.example,'example'));if(w.workplace)detail.append(el('h4','Workplace'),el('p',w.workplace));if(w.casual)detail.append(el('h4','Everyday conversation'),el('p',w.casual));if(Array.isArray(w.related)&&w.related.length){const tags=el('div',null,'tags');for(const t of w.related)tags.append(el('span',t));detail.append(el('h4','Related expressions'),tags)}card.append(head,el('small',[w.ipa,w.category].filter(Boolean).join(' · ')),el('p',w.meaning,'meaning'),detail);list.append(card)}if(!list.children.length)list.append(el('p',lang==='vi'?'Chưa có từ vựng.':'No vocabulary yet.'))}filter.onchange=draw;search.oninput=draw;draw()}
function showBook(){$('workspace').replaceChildren(el('h2',lang==='vi'?'Sổ tay từ vựng':'My vocabulary'));const host=el('div',null,'everyday-panel');$('workspace').append(host);cards(host,saved,true)}
// V2.4: use the native Vocabulary layout anchor and pager for all study tabs.
const youtubeStudyPageState=new WeakMap();
function youtubeStudyPages(panel,data,tab,pages,emptyMessage,language){
 const vi=language==='vi';
 let states=youtubeStudyPageState.get(data);
 if(!states){states={};youtubeStudyPageState.set(data,states)}
 const state=states[tab]||(states[tab]={index:0,list:false});
 const host=el('div',null,'youtube-vocab-navigator youtube-study-pages');
 const tools=el('div',null,'youtube-vocab-tools');
 const scroll=el('div',null,'youtube-vocab-scroll');
 const nav=el('nav',null,'youtube-vocab-navigation');
 nav.setAttribute('aria-label',vi?'Điều hướng bài học':'Lesson navigation');
 const previous=el('button',vi?'‹ Trước':'‹ Previous','youtube-vocab-previous');
 const counter=el('span',null,'youtube-vocab-counter');
 counter.setAttribute('role','status');counter.setAttribute('aria-live','polite');
 const next=el('button',vi?'Tiếp theo ›':'Next ›','youtube-vocab-next');
 const mode=el('button',null,'youtube-vocab-view-mode');
 for(const b of [previous,next,mode])b.type='button';
 nav.append(previous,counter,next,mode);host.append(tools,scroll,nav);panel.append(host);
 for(const page of pages)page.classList.add('youtube-study-page');
 function render(){
  const count=pages.length;
  state.index=Math.max(0,Math.min(state.index,count-1));
  if(!count)state.list=false;
  scroll.replaceChildren();
  if(!count){const message=el('p',emptyMessage,'note');message.setAttribute('role','status');scroll.append(message)}
  else if(state.list)scroll.append(...pages);
  else scroll.append(pages[state.index]);
  scroll.scrollTop=0;
  counter.textContent=count?(state.list?String(count):String(state.index+1)+' / '+count):'0 / 0';
  previous.disabled=!count||state.list||state.index===0;
  next.disabled=!count||state.list||state.index>=count-1;
  mode.disabled=!count;mode.textContent=state.list?(vi?'Từng mục':'Single card'):(vi?'Danh sách':'List');
  mode.setAttribute('aria-pressed',String(state.list));
 }
 previous.onclick=()=>{if(!previous.disabled){state.index--;render()}};
 next.onclick=()=>{if(!next.disabled){state.index++;render()}};
 mode.onclick=()=>{if(!mode.disabled){state.list=!state.list;render()}};
 render();
}
function youtubeOverviewPages(panel,d,a,words,language){
 const vi=language==='vi',pages=[],o=a.overview;
 const hasText=v=>typeof v==='string'&&v.trim();
 const section=(label,value)=>{const card=el('article',null,'lesson'),body=el('div',null,'lesson-block');body.append(el('small',label),el('p',value));card.append(body);return card};
 if(hasText(o))pages.push(section(vi?'TỔNG QUAN':'SUMMARY',o));
 else if(o&&typeof o==='object'){
  if(hasText(o.summary))pages.push(section(vi?'TÓM TẮT':'SUMMARY',o.summary));
  if(hasText(o.takeaway))pages.push(section(vi?'Ý CHÍNH':'KEY TAKEAWAY',o.takeaway));
  const topics=Array.isArray(o.topics)?o.topics.filter(hasText):[];
  if(topics.length){const card=el('article',null,'lesson'),tags=el('div',null,'tags');card.append(el('h3',vi?'Chủ đề':'Topics'));for(const t of topics)tags.append(el('span',t));card.append(tags);pages.push(card)}
 }
 if(pages.length){
  const metrics=el('div',null,'metrics');
  for(const [n,l] of [[words.length,vi?'Cụm từ':'Expressions'],[Array.isArray(a.grammar)?a.grammar.length:0,vi?'Mẫu ngữ pháp':'Grammar patterns']]){
   const m=el('div');m.append(el('strong',String(n)),el('small',l));metrics.append(m)
  }
  pages[0].prepend(metrics);
 }
 youtubeStudyPages(panel,d,'overview',pages,d.reviewed_lesson?(vi?'Phần tổng quan đang chờ duyệt nội dung độc lập.':'Independent overview is awaiting review.'):(vi?'Bài học chưa có nội dung tổng quan.':'No overview in this lesson.'),language);
}

function showResults(d){
 const timedLesson=Boolean(d.youtube_id||d.media_source==='omny');
 window.SpeakyListeningLab?.dispose();
 $('results')?.remove();const out=el('section',null,'everyday-panel');out.id='results';const a=d.analysis||{};const words=Array.isArray(a.vocabulary)?a.vocabulary.filter(w=>w&&typeof w.phrase==='string'):[];
 let refreshVisibleVocabulary=null,versionAction=null,refreshVisualStatus=null;
 const title=el('div',null,'result-heading');title.append(el('small','LEARNING SESSION'),el('h2',d.media_source==='omny'?'Podcast Intelligence':timedLesson?'YouTube Intelligence':'Audio Intelligence'),el('p',d.title||historyAudio?.title||chosen?.name||''));if(timedLesson&&/^[a-f0-9]{32}$/.test(d.history_id||'')&&window.SpeakyCommunityHome?.publishFromHistory){
 const publish=el('button','Publish to Home','home-primary result-publish');publish.type='button';
 publish.onclick=()=>window.SpeakyCommunityHome.publishFromHistory(out,{id:d.history_id,kind:'YouTube',title:d.title||'Untitled',topics:a.community_topics});
 title.append(publish);
 }if(timedLesson&&window.SpeakyAuth?.role?.()==='admin'&&/^[a-f0-9]{32}$/.test(d.history_id||'')&&d.media_source!=='omny'){
 const rights=el('button',lang==='vi'?'Bản quyền':'Copyright');rights.type='button';rights.onclick=()=>window.SpeakyCopyright?.openLesson(d.history_id);title.append(rights);
 }if(d.reviewed_lesson){const line=el('p',lang==='vi'?'Nội dung học được chia sẻ theo phạm vi đã duyệt.':'Learning materials are shared within the reviewed scope.','note');title.append(line);const source=el('a',d.source_channel||'YouTube');source.href=d.youtube_url;source.target='_blank';source.rel='noopener noreferrer';title.append(source)}const credit=window.SpeakyCopyright?.credit(d);if(credit)title.append(credit);
 if(timedLesson&&d.lesson_version&&window.SpeakyLessonVersion){const bar=el('div',null,'lesson-version-bar'),meta=el('div',null,'lesson-version-meta');meta.id='lessonVersionMeta';window.SpeakyLessonVersion.render(meta,d.lesson_version,lang);bar.append(meta);
 if(window.SpeakyAuth?.role?.()==='admin'&&/^[a-f0-9]{32}$/.test(d.history_id||'')){versionAction=el('div',null,'lesson-version-action');bar.append(versionAction);}
 title.append(bar);}out.append(title);const tabs=el('nav',null,'result-tabs'),panel=el('div',null,'result-panel');out.append(tabs,panel);
 function block(label,value,cls){const x=el('div',null,cls||'lesson-block');x.append(el('small',label),el('p',typeof value==='string'?value:'—'));return x}
 function highlight(host,text){const phrases=words.map(w=>w.phrase).filter(Boolean).sort((a,b)=>b.length-a.length);let pos=0;const lower=text.toLowerCase();while(pos<text.length){let hit=-1,word='';for(const phrase of phrases){const i=lower.indexOf(phrase.toLowerCase(),pos);if(i>=0&&(hit<0||i<hit)){hit=i;word=phrase}}if(hit<0){host.append(document.createTextNode(text.slice(pos)));break}host.append(document.createTextNode(text.slice(pos,hit)),el('mark',text.slice(hit,hit+word.length)));pos=hit+word.length}}
 const entries=timedLesson?(window.SpeakyAuth?.role?.()==='admin'?['Overview','Transcript','Listening Lab','Vocabulary','Grammar']:['Overview','Vocabulary','Grammar']):['Overview','Transcript','Vocabulary','Grammar','Tone','Alternatives'];for(const name of entries){const b=el('button',timedLesson&&lang==='vi'?({Lesson:'Bài học',Transcript:'Phụ đề',Vocabulary:'Từ vựng'}[name]||name):name);b.onclick=()=>{refreshVisibleVocabulary=null;if(timedLesson)panel.dataset.studyTab=name.toLowerCase();for(const x of tabs.children)x.classList.toggle('active',x===b);window.SpeakyListeningLab?.dispose();panel.replaceChildren();if(name==='Listening Lab'){window.SpeakyListeningLab.mount(panel,d,lang,{frame:$('youtubePlayer'),connect:youtubeController});return}if(name==='Lesson'){const lesson=el('div');panel.append(lesson);youtubeQuickLesson(lesson,d,words);return}if(name==='Vocabulary'){if(timedLesson){const vocab=el('div');panel.append(vocab);refreshVisibleVocabulary=youtubeVocabulary(vocab,d,words)}else cards(panel,words);return}if(name==='Overview'){if(timedLesson){youtubeOverviewPages(panel,d,a,words,lang);return}if(d.reviewed_lesson&&!a.overview){panel.append(el('p',lang==='vi'?'Phần tổng quan đang chờ duyệt nội dung độc lập.':'Independent overview is awaiting review.','note'));return}const o=a.overview;if(!o||typeof o!=='object'){panel.append(el('p',String(o||'—')));return}const metrics=el('div',null,'metrics');for(const [n,l] of [[String(words.length),'Expressions'],[String(Array.isArray(a.grammar)?a.grammar.length:0),'Grammar patterns']]){const m=el('div');m.append(el('strong',n),el('small',l));metrics.append(m)}const summary=el('article',null,'lesson');summary.append(block('SUMMARY',o.summary));const takeaway=el('article',null,'lesson');takeaway.append(block('KEY TAKEAWAY',o.takeaway));panel.append(metrics,summary,takeaway);const tags=el('div',null,'tags');for(const t of Array.isArray(o.topics)?o.topics:[])tags.append(el('span',t));panel.append(tags);return}
 if(name==='Transcript'&&Array.isArray(d.segments)&&d.segments.length){if(timedLesson)youtubeTranscript(panel,d,highlight);else interactiveTranscript(panel,d,words,highlight);return}if(name==='Transcript'){const toggle=el('button',lang==='vi'?'Ẩn bản dịch':'Hide translation');const list=el('div',null,'dialogue');let visible=true;toggle.onclick=()=>{visible=!visible;list.classList.toggle('hide-translation',!visible);toggle.textContent=visible?'Hide translation':'Show translation'};panel.append(toggle,list);const chunks=Array.isArray(a.dialogue)?a.dialogue.filter(x=>x&&typeof x.text==='string'):[];const norm=t=>String(t).replace(/\s+/g,' ').trim();if(norm(chunks.map(x=>x.text).join(' '))!==norm(d.transcript)){list.append(el('p',lang==='vi'?'Bản gốc đầy đủ (bản chia đoạn chưa khớp hoàn toàn).':'Full original (segmented version did not match exactly).'));for(const t of String(d.transcript||'').match(/[^.!?]+[.!?]*|[.!?]+/g)||[]){const p=el('p',null,'utterance');highlight(p,t.trim());list.append(p)}return}for(const [i,c] of chunks.entries()){const row=el('article',null,'utterance');row.append(el('small',String(i+1).padStart(2,'0')));const p=el('p');highlight(p,c.text);row.append(p,el('p',c.translation,'translation'));list.append(row)}return}
 const value=a[name.toLowerCase()],pagedGrammar=timedLesson&&name==='Grammar',studyPages=[];if(!Array.isArray(value)){if(pagedGrammar){if(typeof value==='string'&&value.trim()){const card=el('article',null,'lesson');card.append(el('p',value,'result-text'));studyPages.push(card)}youtubeStudyPages(panel,d,'grammar',studyPages,lang==='vi'?'Bài học chưa có nội dung ngữ pháp.':'No grammar in this lesson.',lang)}else panel.append(el('p',String(value||'—'),'result-text'));return}for(const [i,v] of value.entries()){if(!v||typeof v!=='object')continue;const card=el('article',null,'lesson');if(!pagedGrammar)card.append(el('small',name.toUpperCase()+' / '+String(i+1).padStart(2,'0')));if(v.title)card.append(el('h3',v.title));if(v.pattern){const pat=el('div',null,'pattern');pat.append(el('small','PATTERN'));const parts=el('div',null,'pattern-parts');for(const [i,t] of v.pattern.split('+').entries()){if(i)parts.append(el('span','+'));parts.append(el('b',t.trim()))}pat.append(parts);card.append(pat)}if(!d.reviewed_lesson||v.original)card.append(block('ORIGINAL',v.original));if(v.alternative)card.append(block('ALTERNATIVE',v.alternative,'pattern'));card.append(el('p',v.explanation));if(typeof v.example==='string'&&v.example.trim())card.append(block('EXAMPLE',v.example,'pattern'));else if(Array.isArray(v.example))for(const e of v.example.filter(x=>typeof x==='string'))card.append(block('EXAMPLE',e,'pattern'));if(Array.isArray(v.examples))for(const e of v.examples.filter(x=>typeof x==='string'&&x.trim()!==String(v.original||'').trim()))card.append(block('PRACTICE',e));for(const [label,key] of [['CASUAL','casual'],['AUSTRALIAN CASUAL','australian'],['PROFESSIONAL','professional'],['DIRECT','direct'],['BALANCED','balanced'],['DIPLOMATIC','diplomatic'],['WHEN TO USE','usage']])if(v[key])card.append(block(label,v[key],'variant'));if(pagedGrammar)studyPages.push(card);else panel.append(card)}if(pagedGrammar){youtubeStudyPages(panel,d,'grammar',studyPages,d.reviewed_lesson&&!d.shared_learning&&!d.ai_review_complete?(lang==='vi'?'Nội dung đang chờ kiểm tra.':'Content awaiting review.'):(lang==='vi'?'Bài học chưa có nội dung ngữ pháp.':'No grammar in this lesson.'),lang);return}if(!value.length)panel.append(el('p',d.shared_learning?(lang==='vi'?'Bài học chưa có nội dung.':'No content in this lesson.'):d.reviewed_lesson?(d.ai_review_complete?(lang==='vi'?'Không có nội dung phù hợp để chia sẻ.':'No content passed review.'):(lang==='vi'?'Nội dung đang chờ kiểm tra.':'Content awaiting review.')):'—'))};tabs.append(b)}$('workspace').append(out);tabs.firstChild.click();
 if(versionAction)window.SpeakyLessonVersion.mountSingle(versionAction,d.history_id,lang,result=>{
   if(result.lesson_version){d.lesson_version=result.lesson_version;window.SpeakyLessonVersion.render($('lessonVersionMeta'),d.lesson_version,lang);}
   let changed=false;
   if(Array.isArray(result.vocabulary)){
     const updated=result.vocabulary.filter(w=>w&&typeof w.phrase==='string');
     changed=JSON.stringify(words)!==JSON.stringify(updated);
     if(changed){words.splice(0,words.length,...updated);a.vocabulary=updated;}
   }
   if(changed&&refreshVisibleVocabulary)refreshVisibleVocabulary();
   if(refreshVisualStatus)refreshVisualStatus(result);
 });
 if(timedLesson&&/^[a-f0-9]{32}$/.test(d.history_id||'')&&['admin','member'].includes(window.SpeakyAuth?.role?.())){
   const visualStatus=el('div',null,'lesson-auto-visual-status lesson-version-feedback');visualStatus.setAttribute('role','status');visualStatus.hidden=true;title.append(visualStatus);
   const vi=lang==='vi',t=(x,y)=>vi?x:y,account=window.SpeakyAuth?.accountKey?.();
   let seen=-1,seenRevision="",errors=0;
   const alive=()=>out.isConnected&&window.SpeakyAuth?.accountKey?.()===account;
   function paintAutoVisual(job){
    const running=['queued','running','vocabulary','illustrating'].includes(job.status);
    visualStatus.hidden=job.status==='none';
    const n=Number.isInteger(job.remaining)?job.remaining:null;
    const messages={queued:t('◷ Đã xếp hàng hoàn thiện bài học tự động. Có thể tiếp tục học.','◷ Lesson completion queued. You can keep studying.'),
      vocabulary:t('◷ Đang rà soát toàn bộ từ vựng trước khi tạo ảnh.','◷ Reviewing all vocabulary before illustrating.')+(Number.isInteger(job.vocabulary_count)?t(' · '+job.vocabulary_count+' cụm hiện có',' · '+job.vocabulary_count+' current expressions'):''),
      illustrating:t('◷ Từ vựng đã hoàn thiện. Đang tạo và kiểm định ảnh.','◷ Vocabulary complete. Generating and validating illustrations.')+(n===null?'':t(' · còn '+n+' cụm',' · '+n+' expressions left')),
      text_partial:t('Chưa hoàn tất kiểm định từ vựng; đã lưu các phần đạt chuẩn, chưa tạo ảnh mới.','Vocabulary review incomplete; valid work saved, no new illustrations requested.'),
      running:t('◷ Đang chuẩn bị hoàn thiện bài học','◷ Preparing lesson completion'),
      complete:job.visual_coverage?.state==='pending'?t('Từ vựng đã lưu · Chưa có ảnh đạt chuẩn; còn '+n+' cụm cần rà soát.','Vocabulary saved · No approved illustrations yet; '+n+' expressions need review.'):job.visual_coverage?.state==='text_only'?t('Đã rà soát hình ảnh; chưa tìm được minh họa phù hợp. Từ vựng vẫn được lưu dạng chữ.','Visual review finished; no suitable illustrations found. Vocabulary is saved as text.'):job.visual_coverage?.state==='empty'?t('Đã lưu bài học · Không có cụm từ phù hợp để minh họa.','Lesson saved · No expressions suitable for illustrations.'):job.visual_coverage?.illustrated>0?t('Đã lưu '+job.visual_coverage.illustrated+' cụm có hình ảnh.','Saved '+job.visual_coverage.illustrated+' illustrated expressions.'):t('Đã xử lý từ vựng; kiểm tra tab từ vựng để xem hình ảnh hiện có.','Vocabulary processed; check the vocabulary tab for existing illustrations.'),
      partial:t('Một số thành phần hoặc ảnh chưa đạt kiểm định; nội dung đạt chuẩn đã được lưu.','Some components or illustrations need review; valid content retained.'),
      failed:t('Chưa hoàn tất bài học tự động. Dữ liệu đã lưu; kiểm tra kết nối AI.','Automatic lesson completion failed. Saved work retained; check AI connectivity.'),
      deferred:t('Hàng đợi ảnh đang đầy; bài học đã lưu.','Image queue is full; lesson saved.'),
      interrupted:t('Tiến trình ảnh bị gián đoạn khi máy chủ khởi động lại. Bài học đã lưu.','Image work interrupted by server restart. Lesson saved.'),
      unavailable:t('Chưa thể tạo ảnh tự động; bài học đã lưu.','Automatic illustrations unavailable; lesson saved.')};
    visualStatus.textContent=messages[job.status]||'';
    if(running)setTimeout(pollAutoVisual,5000);
   }
   async function pollAutoVisual(){
    if(!alive())return;
    try{
     const r=await speakyFetch('/api/history/'+encodeURIComponent(d.history_id)+'/auto-visual?seen='+seen+'&revision='+encodeURIComponent(seenRevision));
     if(!alive())return;
     if(r.status===401||r.status===403||r.status===404){visualStatus.hidden=true;return}
     if(!r.ok)throw Error('status unavailable');
     const j=await r.json();if(!alive())return;errors=0;
     if(j.lesson_version){d.lesson_version=j.lesson_version;window.SpeakyLessonVersion?.render(out.querySelector('#lessonVersionMeta'),d.lesson_version,lang);}
     if(Array.isArray(j.vocabulary)){
      const updated=j.vocabulary.filter(w=>w&&typeof w.phrase==='string');
      if(JSON.stringify(words)!==JSON.stringify(updated)){words.splice(0,words.length,...updated);a.vocabulary=updated;if(refreshVisibleVocabulary)refreshVisibleVocabulary();}
     }
     if(Number.isInteger(j.remaining))seen=j.remaining;
     if(typeof j.revision==='string')seenRevision=j.revision;
     paintAutoVisual(j);
    }catch(e){if(alive()&&errors++<5)setTimeout(pollAutoVisual,Math.min(30000,5000*(errors+1)));}
   }
   refreshVisualStatus=result=>{
    const job=result.auto_visual;
    if(!job||!['complete','partial'].includes(job.status)||!result.visual_coverage)return;
    const status=job.status==='partial'&&!result.image_pending&&result.lesson_version?.status==='current'?'complete':job.status;
    paintAutoVisual({...job,status,remaining:result.image_pending,visual_coverage:result.visual_coverage});
   };
   if(d.auto_visual_job&&['queued','running','vocabulary','illustrating'].includes(d.auto_visual_job.status))paintAutoVisual(d.auto_visual_job);
   else pollAutoVisual();
 }
 if(timedLesson)window.SpeakyDiscussion?.mount(out,{localId:d.history_id,publicationId:d.discussion_publication});return out}

function interactiveTranscript(panel,d,words,highlight){
 const player=$('player'); const segs=d.segments; const translations=new Map((Array.isArray(d.analysis?.segment_translations)?d.analysis.segment_translations:[]).filter(x=>x&&typeof x.id==='string').map(x=>[x.id,x.translation]));
 const fmt=t=>{t=Math.max(0,Math.floor(t||0));return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')};
 const bar=el('div',null,'audio-toolbar'); const play=el('button','▶ Play / Pause'); play.onclick=()=>{if(player.paused)player.play().catch(e=>{$('status').textContent='Audio playback failed: '+e.message});else player.pause()};
 const speed=el('select');speed.setAttribute('aria-label','Playback speed');for(const n of [0.75,1,1.25,1.5,2]){const o=el('option',n+'×');o.value=n;speed.append(o)}speed.value=player.playbackRate;speed.onchange=()=>player.playbackRate=Number(speed.value);
 const seek=el('input');seek.type='range';seek.min=0;seek.max=d.duration||segs.at(-1).end;seek.step=.1;seek.value=player.currentTime;seek.setAttribute('aria-label','Audio position');seek.oninput=()=>player.currentTime=Number(seek.value);const clock=el('small');bar.append(play,speed,seek,clock);panel.append(bar);
 const toggle=el('button','Hide translation');const list=el('div',null,'dialogue');toggle.onclick=()=>{const hide=list.classList.toggle('hide-translation');toggle.textContent=hide?'Show translation':'Hide translation'};panel.append(toggle,list);const rows=[];
 for(const seg of segs){const row=el('article',null,'utterance timed');const head=el('div',null,'segment-head');const speaker=el('span','Speaker '+seg.speaker,'speaker');speaker.dataset.speaker=seg.speaker;const listen=el('button','▶ '+fmt(seg.start)+' – '+fmt(seg.end));listen.onclick=()=>{player.currentTime=seg.start;player.play().catch(e=>{$('status').textContent='Audio playback failed: '+e.message})};head.append(speaker,listen);const p=el('p');highlight(p,seg.text);row.append(head,p,el('p',translations.get(seg.id)||'—','translation'));list.append(row);rows.push(row)}
 function sync(){if(!panel.isConnected||!list.isConnected){player.removeEventListener('timeupdate',sync);return}const t=player.currentTime;seek.value=t;clock.textContent=fmt(t)+' / '+fmt(d.duration);segs.forEach((s,i)=>rows[i].classList.toggle('current',t>=s.start&&t<s.end))}player.addEventListener('timeupdate',sync);sync();
}

function showEveryday(restored=null){
 const host=$('workspace'), say=mode==='Say it Right', studio=mode==='Mind Map', kind=studio?'mindmap':say?'say':'reaction';host.replaceChildren();
 const panel=el('section',null,'everyday-panel'), heading=el('h2',studio?'✦ Mind Map Studio':say?'💭 Say it Right':'😮 Reaction');
 const input=el('textarea');input.rows=4;input.maxLength=6000;input.placeholder=studio?'Enter a topic in English or Vietnamese…':say?'Nhập suy nghĩ bằng tiếng Việt…':'Nhập tình huống bạn muốn phản ứng…';input.setAttribute('aria-label',input.placeholder);
 const level=el('select');for(const l of ['Beginner','Intermediate','Advanced'])level.append(el('option',l));level.value=localStorage.getItem('speakyLevel')||'Intermediate';level.onchange=()=>localStorage.setItem('speakyLevel',level.value);
 const tools=el('div',null,'settings'), label=el('label','Level '), go=el('button',studio?'✦ Generate Mind Map':say?'Say it Right':'Generate reactions','primary');label.append(level);tools.append(label,go);
 const status=el('p',null,'note'), out=el('div');status.setAttribute('role','status');panel.append(heading,input,tools,status,out);host.append(panel);if(say){heading.after(el('p','Fix your English, sound more natural, and get better ideas.','say-subtitle'));input.rows=2;input.placeholder='Type your sentence in English or Vietnamese…';}
 if(studio){heading.after(el('p','Explore any topic. Discover new perspectives. Speak naturally.'));const suggestions=el('div',null,'settings');for(const t of ['Electric cars','Working from home','Artificial intelligence','Life in Australia','Travel']){const b=el('button',t);b.onclick=()=>{input.value=t;input.focus()};suggestions.append(b)}input.after(suggestions)}
 let context='', used=[], lessonLevel='Intermediate';
 async function request(k,text,previous=[],history_id=""){const r=await speakyFetch('/api/everyday',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:k,text,previous,history_id,level:lessonLevel,lang})});const d=await r.json();if(!r.ok)throw Error(typeof d.detail==='string'?d.detail:'Request failed');return d}
 function sentence(item,source){if(!item||typeof item.text!=='string')return el('div');const row=el('div',null,'everyday-sentence'), body=el('div',null,'sentence-body'), actions=el('div',null,'sentence-actions');const strong=el('strong');const terms=(item.highlights||[]).filter(x=>typeof x==='string'&&x.trim()).sort((a,b)=>b.length-a.length);let rest=item.text||'';while(rest.length){let hit=-1,term='';for(const x of terms){const i=rest.toLowerCase().indexOf(x.toLowerCase());if(i>=0&&(hit<0||i<hit)){hit=i;term=x}}if(hit<0){strong.append(document.createTextNode(rest));break}strong.append(document.createTextNode(rest.slice(0,hit)),el('mark',rest.slice(hit,hit+term.length)));rest=rest.slice(hit+term.length)}body.append(strong,el('p',item.meaning||'','translation'));if(item.example)body.append(el('p',item.example,'example'));const speak=el('button','🔊');speak.setAttribute('aria-label','Listen to sentence');speak.onclick=()=>{if(!window.speechSynthesis)return;const u=new SpeechSynthesisUtterance(item.text);u.lang='en-AU';speechSynthesis.cancel();speechSynthesis.speak(u)};const exists=()=>saved.some(w=>w.phrase.toLowerCase()===item.text.toLowerCase());const save=el('button',exists()?'✓ Saved':'＋ Save');save.onclick=async()=>{save.disabled=true;try{const remove=exists();const r=await speakyFetch(remove?'/api/vocabulary?phrase='+encodeURIComponent(item.text):'/api/vocabulary',{method:remove?'DELETE':'POST',headers:{'Content-Type':'application/json'},...(remove?{}:{body:JSON.stringify({phrase:item.text,category:'Expression',meaning:item.meaning||'',context:source+' · '+context.slice(0,2000),example:item.example||item.text})})});if(!r.ok)throw Error('Could not save');await refreshBook();save.textContent=exists()?'✓ Saved':'＋ Save'}catch(e){status.textContent=e.message}finally{save.disabled=false}};actions.append(speak,save);row.append(body,actions);return row}
 function group(title,items){const g=el('section',null,'lesson');g.append(el('h3',title));for(const item of Array.isArray(items)?items:[])g.append(sentence(item,say?'Say it Right':'Reaction'));out.append(g);return g}
 function grouped(all){const g=new Map();for(const x of all){if(!x.label||typeof x.text!=='string')continue;const k=x.label.trim();if(!g.has(k))g.set(k,[]);g.get(k).push(x)}return g.size===4&&[...g.values()].every(v=>v.length===2)?g:null}
 function sentenceLibrary(groups){const section=el('section',null,'map-library compact-map-library');const header=el('div',null,'map-library-header'),title=el('div');title.append(el('h3','Mind Map Sentences'),el('small','4 perspectives · 8 expressions'));const toggle=el('button','Show translations');toggle.type='button';toggle.setAttribute('aria-expanded','false');toggle.onclick=()=>{const show=section.classList.toggle('show-translations');toggle.textContent=show?'Hide translations':'Show translations';toggle.setAttribute('aria-expanded',String(show))};header.append(title,toggle);section.append(header);let i=0;for(const [label,items] of groups){const group=el('section',null,'map-library-group');group.append(el('h4',++i+'. '+label));for(const item of items)group.append(sentence(item,'Mind Map'));section.append(group)}return section}

 async function paintMap(d,groups,target){
 const payload={topic:d.map_topic||context,angles:[...groups.keys()],sentences:[...groups.values()].map(v=>v.map(x=>x.text))};
 async function post(path,data){const r=await speakyFetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const j=await r.json();if(!r.ok)throw Error(typeof j.detail==='string'?j.detail:'Request failed');return j}
 const j=await post('/api/sketch-art',payload), original=j.url.split('/').pop();let current=j.url;
 const img=el('img');img.className='visual-mindmap';img.alt='Illustrated English Mind Map';img.src=current;await img.decode();
 const view=el('a','View full size');view.href=current;view.target='_blank';view.rel='noopener';
 const download=el('button','Download PNG'),share=el('button','More share options'),controls=el('div',null,'sketch-controls');controls.append(view,download,share);
 const custom=el('section',null,'map-customize'),input=el('textarea'),refine=el('button','✦ Refine Mind Map','map-refine-button'),notice=el('p'),versions=el('div',null,'map-versions'),suggestions=el('div',null,'map-suggestions');input.rows=3;input.maxLength=1000;input.placeholder='Describe visual changes in English or Vietnamese…';notice.setAttribute('role','status');
 for(const t of ['More human elements','Richer background','More vibrant colours','Simpler illustrations','Larger text','More realistic sketches']){const b=el('button',t);b.onclick=()=>{input.value=(input.value?input.value+'. ':'')+t};suggestions.append(b)}
 const ring=el('div',null,'map-refine-ring');ring.append(refine);custom.append(el('h3','✦ Make it yours'),el('p','A little creativity makes it uniquely yours.','map-custom-desc'),input,suggestions,ring,el('small','Each new refinement may incur image API cost. Learning sentences stay unchanged.'),notice);const versionPanel=el('section',null,'map-version-panel');versionPanel.append(el('h4','Image versions'),versions);
 let file=null,busy=false;
 const social=el('section',null,'map-social'),socialGrid=el('div',null,'map-social-grid'),socialNotice=el('p','Choose a network to download your image and open its website. Attach the PNG to your post.','map-social-note');socialNotice.setAttribute('role','status');
 const networks=[['Facebook','f','#1877F2','https://www.facebook.com/'],['Instagram','◎','#C13584','https://www.instagram.com/'],['LinkedIn','in','#0A66C2','https://www.linkedin.com/feed/'],['X','X','#202124','https://x.com/compose/post'],['WhatsApp','☎','#16834A','https://web.whatsapp.com/'],['Messenger','ϟ','#0866FF','https://www.messenger.com/'],['Threads','@','#202124','https://www.threads.com/'],['Pinterest','P','#BD081C','https://www.pinterest.com/']];
 for(const [name,mark,color,url] of networks){const b=el('button',null,'map-social-button'),icon=el('span',mark,'map-social-icon');icon.style.backgroundColor=color;icon.setAttribute('aria-hidden','true');b.append(icon,el('span',name));b.onclick=()=>{if(!file){socialNotice.textContent='Please wait until the image is ready.';return}saveImage();window.open(url,'_blank','noopener,noreferrer');socialNotice.textContent='PNG download requested. Attach it in '+name+'.'};socialGrid.append(b)}
 const toggle=el('button','Share options ▾','map-share-toggle'),panel=el('div',null,'map-share-panel'),close=el('button','×','map-share-close'),heading=el('div',null,'map-share-heading');close.setAttribute('aria-label','Close share options');heading.append(el('h3','Share your creation'),close);panel.append(heading,socialGrid,socialNotice,share);controls.append(toggle);social.append(controls,panel);panel.hidden=true;toggle.setAttribute('aria-expanded','false');
 function setShare(open){panel.hidden=!open;toggle.setAttribute('aria-expanded',String(open));toggle.textContent=open?'Share options ▴':'Share options ▾'}
 toggle.onclick=()=>setShare(panel.hidden);close.onclick=()=>{setShare(false);toggle.focus()};social.addEventListener('focusout',e=>{if(e.relatedTarget&&!social.contains(e.relatedTarget))setShare(false)});social.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){setShare(false);toggle.focus()}});const outside=e=>{if(!social.isConnected){document.removeEventListener('pointerdown',outside);return}if(!social.contains(e.target))setShare(false)};document.addEventListener('pointerdown',outside);


 async function select(url){file=null;share.disabled=download.disabled=true;const next=new Image();next.src=url;await next.decode();current=url;img.src=url;view.href=url;const canvas=document.createElement('canvas');canvas.width=next.naturalWidth;canvas.height=next.naturalHeight+48;const c=canvas.getContext('2d');c.fillStyle='#FAF7ED';c.fillRect(0,0,canvas.width,canvas.height);c.drawImage(next,0,0);c.fillStyle='#203B56';c.font='bold 24px sans-serif';c.fillText('FluenBee',24,canvas.height-15);c.font='18px sans-serif';c.textAlign='right';c.fillText('Explore ideas. Speak naturally.',canvas.width-24,canvas.height-15);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error('Could not prepare export');file=new File([blob],'FluenBee-MindMap.png',{type:'image/png'});share.disabled=download.disabled=false;for(const b of versions.children)b.setAttribute('aria-pressed',String(b.dataset.url===current))}
 function saveImage(){if(!file)return;const url=URL.createObjectURL(file),a=el('a');a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}
 download.onclick=saveImage;share.onclick=async()=>{if(!file)return;try{if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:'FluenBee Mind Map'});else{saveImage();notice.textContent='Image downloaded. Attach it in your social app.'}}catch(e){if(e.name!=='AbortError'){notice.textContent='Sharing unavailable. Use Download PNG.'}}};
 async function refreshVersions(){const r=await speakyFetch('/api/sketch-versions/'+original);if(!r.ok)throw Error('Could not load versions');const data=await r.json();versions.replaceChildren();for(const [i,v] of [{url:j.url,instruction:'Original'},...data.versions].entries()){const b=el('button',null,'map-version-tile'),thumb=el('img');thumb.src=v.url;thumb.loading='lazy';thumb.alt='';b.append(thumb,el('span',i?'Version '+(i+1):'Original'));b.dataset.url=v.url;b.title=v.instruction;b.setAttribute('aria-pressed',String(v.url===current));b.onclick=async()=>{if(busy)return;busy=true;refine.disabled=true;try{await select(v.url);notice.textContent='Version selected'}catch(e){notice.textContent=e.message}finally{busy=false;refine.disabled=false}};versions.append(b)}}
 refine.onclick=async()=>{if(busy||!input.value.trim())return;if(!confirm('Create a new image version? This may incur API cost.'))return;busy=true;refine.disabled=true;notice.textContent='Refining image…';try{const result=await post('/api/sketch-refine',{...payload,original,parent:current.split('/').pop(),instruction:input.value.trim()});await select(result.url);await refreshVersions();notice.textContent=result.cached?'Cached version loaded':'New version saved';input.value=''}catch(e){notice.textContent=e.message}finally{busy=false;refine.disabled=false}};
 target.replaceChildren(el('h3','Mind Map'),img,social,custom,versionPanel,sentenceLibrary(groups));try{await select(current);await refreshVersions()}catch(e){notice.textContent=e.message}return j}

 function renderSay(d){
 const layout=el('div',null,'say-layout'), left=el('div',null,'say-column'), right=left;layout.append(left);out.append(layout);
 const card=(parent,title,cls='')=>{const c=el('section',null,'say-card '+cls);c.append(el('h3',title));parent.append(c);return c};
 const original=card(left,'Your sentence','say-original');const originalText=el('p');const mistakes=(d.breakdown||[]).filter(x=>String(x.literal||'').trim().toLowerCase()!==String(x.en||'').trim().toLowerCase()).filter(x=>x.type!=='naturalness').map(x=>x.literal).filter(x=>typeof x==='string'&&x.trim()&&context.toLowerCase().includes(x.toLowerCase())).sort((a,b)=>b.length-a.length);let remaining=context;while(remaining){let hit=-1,term='';for(const m of mistakes){const i=remaining.toLowerCase().indexOf(m.toLowerCase());if(i>=0&&(hit<0||i<hit)){hit=i;term=m}}if(hit<0){originalText.append(document.createTextNode(remaining));break}originalText.append(document.createTextNode(remaining.slice(0,hit)),el('span',remaining.slice(hit,hit+term.length),'literal'));remaining=remaining.slice(hit+term.length)}original.append(originalText);
 const best=card(left,'Best natural English','say-best');best.append(sentence(d.best,'Say it Right'));const corrected=best.querySelector('.sentence-body strong');if(corrected){const terms=(d.breakdown||[]).filter(x=>x.literal&&String(x.literal).trim().toLowerCase()!==String(x.en||'').trim().toLowerCase()&&context.toLowerCase().includes(String(x.literal).toLowerCase())).map(x=>x.en).concat(Array.isArray(d.best?.highlights)?d.best.highlights:[]).filter(x=>typeof x==='string'&&x.trim()).sort((a,b)=>b.length-a.length);let rest=corrected.textContent;corrected.replaceChildren();while(rest){let hit=-1,term='';for(const t of terms){const i=rest.toLowerCase().indexOf(t.toLowerCase());if(i>=0&&(hit<0||i<hit)){hit=i;term=t}}if(hit<0){corrected.append(document.createTextNode(rest));break}corrected.append(document.createTextNode(rest.slice(0,hit)),el('span',rest.slice(hit,hit+term.length),'say-repaired'));rest=rest.slice(hit+term.length)}}
 const summary=el('section',null,'say-card say-summary');left.insertBefore(summary,original);summary.append(original,best);
 const lower=el('div',null,'sketch-layout'), answerSide=el('div',null,'sketch-answer-side'), mapSide=el('div',null,'sketch-map-side');lower.append(answerSide,mapSide);left.append(lower);
 const full=el('button','💬 Show a full answer','sketch-trigger'), extend=el('button','✦ Mind Map','sketch-trigger');answerSide.append(full);mapSide.append(extend);
 const answer=card(answerSide,'Answer + Reason + Detail','say-answer'), ideas=card(mapSide,'Mind Map','sketch-paper');lower.classList.add('exclusive-sketch');lower.append(answer,ideas);function showPanel(panel){answer.hidden=panel!=='answer';ideas.hidden=panel!=='map';full.setAttribute('aria-expanded',String(!answer.hidden));extend.setAttribute('aria-expanded',String(!ideas.hidden))}showPanel(null);
 let all=Array.isArray(d.ideas)?d.ideas:[];let running=false;
 const more=el('button','Explore more ideas');
 function doodle(i){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 60 42');svg.setAttribute('aria-hidden','true');const paths=['M5 32 Q18 5 32 18 T55 10 M8 36 L53 36','M9 10 L49 10 L45 34 L12 35 Z M18 17 L40 17 M18 24 L35 24','M30 3 L16 23 L29 22 L24 39 L46 15 L33 16 Z','M5 13 H52 L44 5 M55 29 H8 L16 37','M6 21 Q30 -5 54 21 Q30 47 6 21 Z M30 12 A9 9 0 1 0 30 30 A9 9 0 1 0 30 12','M30 4 V38 M13 21 H47 M17 8 L43 34 M43 8 L17 34'];const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',paths[i%6]);path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','2');path.setAttribute('stroke-linecap','round');svg.append(path);return svg}

 let visualUrl='';
 async function expand(){if(running)return;running=true;extend.disabled=full.disabled=true;ideas.hidden=false;ideas.replaceChildren(el('h3','Mind Map'),el('p','Creating your illustrated Mind Map…','sketch-art-status'));try{if(!grouped(all)){status.textContent='Generating four angles…';const r=await request('extend',context,[],d.history_id||'');d.map_topic=r.map_topic;all=r.ideas||[];d.ideas=all}const groups=grouped(all);if(!groups)throw Error('Four distinct angles required. Try again.');status.textContent='Generating Mind Map image…';const j=await paintMap(d,groups,ideas);visualUrl=j.url;status.textContent=j.cached?'Cached Mind Map loaded':'Hoàn tất'}catch(e){visualUrl='';ideas.replaceChildren(el('h3','Mind Map'),el('p',e.message,'sketch-art-status'));if(grouped(all))ideas.append(sentenceLibrary(grouped(all)));status.textContent=e.message}finally{running=false;extend.disabled=full.disabled=false}}
 extend.onclick=()=>{if(running)return;if(!ideas.hidden){showPanel(null);return}showPanel('map');if(!visualUrl)expand()};
 function normalizeAnswer(value){if(typeof value==='string')value={text:value};if(!value||typeof value.text!=='string'||!value.text.trim())return null;return {...value,text:value.text.trim(),meaning:typeof value.meaning==='string'?value.meaning:'',highlights:Array.isArray(value.highlights)?value.highlights.filter(x=>typeof x==='string'&&x.trim()):[]}}
 function paintAnswer(){answer.replaceChildren(el('h3','Answer + Reason + Detail'),el('small','Suggested full reply'),sentence(d.answer,'Answer Builder'));showPanel('answer')}
 d.answer=normalizeAnswer(d.answer);
 full.onclick=async()=>{if(running)return;if(!answer.hidden){showPanel(null);return}showPanel('answer');if(d.answer)return;answer.replaceChildren(el('h3','Answer + Reason + Detail'),el('p','Building a reply…'));running=true;full.disabled=extend.disabled=more.disabled=true;try{status.textContent='Building a reply…';const r=await request('full',context,[],d.history_id||'');d.answer=normalizeAnswer(r.answer);if(!d.answer)throw Error('Full answer is missing or invalid. Please try again.');paintAnswer();status.textContent='Hoàn tất'}catch(e){d.answer=null;answer.hidden=false;answer.replaceChildren(el('h3','Answer + Reason + Detail'),el('p',e.message||'Could not build reply. Please try again.'),el('small','Click Show a full answer to retry.'));status.textContent=e.message}finally{running=false;full.disabled=extend.disabled=more.disabled=false}};if(d.answer)paintAnswer();
 const breakdown=card(right,'Break it down','say-breakdown');const fixes=el('div',null,'say-fix-grid');breakdown.append(fixes);left.insertBefore(breakdown,lower);
 const entries=Array.isArray(d.breakdown)?d.breakdown:[];const changed=entries.filter(x=>x.literal&&String(x.literal).trim().toLowerCase()!==String(x.en||'').trim().toLowerCase());
 for(const x of (changed.length?changed:entries)){
 const c=el('div',null,'say-fix'), compare=el('div',null,'say-compare');
 if(x.literal&&String(x.literal).trim().toLowerCase()!==String(x.en||'').trim().toLowerCase()){const wrong=el('div');wrong.append(el('p',x.literal,x.type==='naturalness'?'say-original-phrase':'literal'));compare.append(wrong,el('span','→','say-compare-arrow'))}else{compare.classList.add('say-no-error')}
 const correct=el('div');correct.append(el('p',x.en||'','say-correct'));compare.append(correct);c.append(compare);
 if(x.why){const details=el('div',null,'say-details');const part=el('div');const explanation=el('p');for(const [i,t] of String(x.why).split('**').entries())explanation.append(i%2?el('strong',t):document.createTextNode(t));part.append(explanation);details.append(part);c.append(details)}fixes.append(c)}
 if(!entries.length)breakdown.hidden=true;
 if(d.practice?.prompt&&d.practice?.answer){const practice=card(right,'Make it yours','say-practice');practice.append(el('p',d.practice.prompt));const field=el('textarea');field.rows=3;field.placeholder='Type your answer in English…';const check=el('button','Check my answer','primary'), reveal=el('button','Show answer'), feedback=el('div');practice.append(field,check,reveal,feedback);reveal.onclick=()=>{feedback.replaceChildren(el('strong',d.practice.answer))};check.onclick=async()=>{if(!field.value.trim())return;check.disabled=true;try{const r=await request('practice',JSON.stringify({exercise:d.practice.prompt,answer:field.value}));feedback.replaceChildren(sentence(r.feedback,'Practice'))}catch(e){feedback.textContent=e.message}finally{check.disabled=false}}}
 }
 async function renderStudio(d){const target=el('section',null,'say-card sketch-paper studio-map');out.append(target);const groups=grouped(d.ideas||[]);if(!groups)throw Error('Four distinct angles required. Try again.');const retry=el('button','Retry image');async function draw(){retry.disabled=true;target.replaceChildren(el('h3','Mind Map'),el('p','Creating your illustrated Mind Map…','sketch-art-status'));try{const j=await paintMap(d,groups,target);status.textContent=j.cached?'Cached Mind Map loaded':'Saved to History'}catch(e){target.replaceChildren(el('h3','Mind Map'),el('p',e.message),retry,sentenceLibrary(groups));status.textContent=e.message}finally{retry.disabled=false}}retry.onclick=draw;await draw()}
 go.onclick=async()=>{if(!input.value.trim())return;go.disabled=true;out.replaceChildren();status.textContent='Đang tạo bài học…';context=input.value.trim();lessonLevel=level.value;used=[];try{const d=restored?restored.data:await request(kind,context);restored=null;if(!panel.isConnected)return;if(studio){await renderStudio(d)}else if(say){renderSay(d)}else{for(const g of d.groups||[])group(g.title,g.items);const troll=group('😜 Trêu & troll',d.troll);used=(d.troll||[]).map(x=>x.text);const more=el('button','😈 Trêu thêm, troll hơn nữa');troll.append(more);more.onclick=async()=>{more.disabled=true;try{const r=await request('more',context,used);for(const x of r.troll||[]){if(!x.text||used.some(t=>t.trim().toLowerCase()===x.text.trim().toLowerCase()))continue;used.push(x.text);troll.insertBefore(sentence(x,'Reaction'),more)}}catch(e){status.textContent=e.message}finally{more.disabled=false}};group('💬 Hỏi tiếp để nói chuyện',d.followups);group('⭐ Cụm từ hữu ích',d.useful);const avoid=el('section',null,'lesson');avoid.append(el('h3','🚫 Tránh nói'));for(const x of d.avoid||[])avoid.append(el('strong',x.text),el('p',x.reason));out.append(avoid)}if(!studio)status.textContent='Hoàn tất'}catch(e){status.textContent=e.message}finally{go.disabled=false}};
 if(restored){input.value=restored.title;go.click()}
}

async function localAPI(path,options){const r=await speakyFetch(path,options);if(!r.ok)throw Error('Request failed: '+r.status);return r.json()}
// Reuse the existing lesson renderers for History and Community. No new analysis.
function openStoredLesson(lesson,id){
 if(lesson.kind==='Audio'){if(url){URL.revokeObjectURL(url);url=null}chosen=null;trimOriginal=null;historyAudio={title:lesson.title,src:'/api/history/'+encodeURIComponent(id)+'/audio'};last=lesson.data;mode='Audio';render()}
 else if(lesson.kind==='YouTube'){mode='YouTube';render();showYouTube(lesson.data)}
 else if(lesson.kind==='conversation'){mode='Conversation';render();showConversation({...lesson.data,history_id:id})}
 else{mode=lesson.kind==='mindmap'?'Mind Map':lesson.kind==='say'?'Say it Right':'Reaction';render();showEveryday(lesson)}
}
async function showHistory(){
 const panel=el('section',null,'everyday-panel history-manager');$('workspace').replaceChildren(panel);panel.append(el('h2','Learning History'));
 try{let list=await localAPI('/api/history');if(!panel.isConnected)return;
 const labels={Audio:'Audio',YouTube:'YouTube',say:'Say it Right',reaction:'Reaction',conversation:'Conversation',mindmap:'Mind Map'};
 const cats=el('div',null,'hm-cats'), tools=el('div',null,'hm-tools'), area=el('div'), footer=el('div',null,'hm-tools');panel.append(cats,tools,area,footer);
 let cat='All',page=0,group=true,selected=new Set(),expanded=new Set(),deleting=false,restoring=false;
 const search=el('input');search.placeholder='Search lessons…';search.type='search';search.setAttribute('aria-label','Search lessons');const sort=el('select');for(const [v,t] of [['new','Newest first'],['old','Oldest first']]){const o=el('option',t);o.value=v;sort.append(o)}const check=el('input');check.type='checkbox';check.checked=true;const label=el('label');label.append(check,document.createTextNode(' Group duplicates'));const remove=el('button','Delete selected'),restore=el('button',lang==='vi'?'Khôi phục tên video gốc':'Restore original video titles'),titleStatus=el('p','','note');titleStatus.setAttribute('role','status');tools.append(search,sort,label,restore,remove);panel.insertBefore(titleStatus,area);
 const upgrade = window.SpeakyAuth.role()==='admin' ? mountLessonUpgrade(panel,tools,()=>draw(),lang) : null;
 function setTitle(x,result){if(result.restored)x.title=result.title;return result.restored}
 async function restoreOne(x){return setTitle(x,await localAPI('/api/history/'+encodeURIComponent(x.id)+'/restore-video-title',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}))}
 restore.onclick=async()=>{
   if(restoring||deleting)return;
   const videos=list.filter(x=>x.kind==='YouTube'&&(!selected.size||selected.has(x.id)));
   if(!videos.length)return;
   restoring=true;draw();let done=0,failed=0;
   for(const x of videos){if(!panel.isConnected)break;titleStatus.textContent=(lang==='vi'?'Đang khôi phục tên video: ':'Restoring video titles: ')+(done+failed+1)+' / '+videos.length;
     try{if(await restoreOne(x))done++;else failed++}catch{failed++}
   }
   restoring=false;if(panel.isConnected){expanded.clear();draw();titleStatus.textContent=lang==='vi'?('Đã khôi phục '+done+' tên video. '+failed+' bài chưa lấy được tên gốc (giữ nguyên tên đã lưu).'):('Restored '+done+' video titles. '+failed+' unavailable (saved titles retained).')}
 };
 async function publishVideo(x,menu){
   if(restoring||deleting)return;menu.open=false;restoring=true;draw();
   let restored=false;try{restored=await restoreOne(x)}catch{}
   restoring=false;if(!panel.isConnected)return;draw();
   titleStatus.textContent=restored?'':(lang==='vi'?'Chưa lấy được tên gốc; bài sẽ dùng tên đã lưu nếu bạn đăng.':'Original title unavailable; publishing will use the saved title.');
   window.SpeakyCommunityHome.publishFromHistory(panel,{...x,titleUnavailable:!restored});
 }
 function reset(){page=0;selected.clear();draw()}const hubStudyFilter=window.SpeakyHubStudy?.libraryFilters(list,tools,reset)||(()=>true);search.oninput=sort.onchange=reset;check.onchange=()=>{group=check.checked;reset()};
 async function openLesson(x) {try{const lesson=await localAPI('/api/history/'+encodeURIComponent(x.id));if(panel.isConnected)openStoredLesson(lesson,x.id)}catch(e){alert(e.message)}}
 async function erase(ids){if(deleting||restoring||!ids.length||!confirm('Delete '+ids.length+' lesson(s)? This cannot be undone.'))return;deleting=true;draw();let failed=0;for(const id of ids){try{await localAPI('/api/history/'+encodeURIComponent(id),{method:'DELETE'});list=list.filter(x=>x.id!==id);selected.delete(id)}catch(e){failed++}}deleting=false;if(panel.isConnected)draw();if(failed)alert(failed+' lesson(s) could not be deleted.');}
 remove.onclick=()=>erase([...selected]);
 function draw(){cats.replaceChildren();area.replaceChildren();footer.replaceChildren();const kinds=[...new Set(['Audio','YouTube','say','reaction',...list.map(x=>x.kind)])];for(const k of ['All',...kinds]){const btn=el('button',null,'hm-cat');btn.append(el('strong',String(list.filter(x=>k==='All'||x.kind===k).length)),el('span',k==='All'?'All lessons':labels[k]||k));btn.classList.toggle('active',cat===k);btn.setAttribute('aria-pressed',String(cat===k));btn.onclick=()=>{cat=k;reset()};cats.append(btn)}
 const rows=list.filter(x=>hubStudyFilter(x)&&(cat==='All'||x.kind===cat)&&String(x.title||'').toLowerCase().includes(search.value.trim().toLowerCase())).sort((a,b)=>sort.value==='new'?b.created-a.created:a.created-b.created);const groups=new Map();for(const x of rows){const key=group?JSON.stringify([x.kind,String(x.title||'').trim()]):x.id;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(x)}const entries=[...groups.entries()];page=Math.min(page,Math.max(0,Math.ceil(entries.length/20)-1));restore.disabled=restoring||deleting||!list.some(x=>x.kind==='YouTube'&&(!selected.size||selected.has(x.id)));remove.disabled=deleting||restoring||!selected.size;remove.textContent=selected.size?'Delete selected ('+selected.size+')':'Delete selected';let day='';
 function row(x,items,key,child=false){const r=el('div',null,'hm-row'+(child?' hm-child':''));const cb=el('input');cb.type='checkbox';cb.setAttribute('aria-label','Select '+x.title);cb.checked=items.every(y=>selected.has(y.id));cb.indeterminate=!cb.checked&&items.some(y=>selected.has(y.id));cb.disabled=deleting||restoring;cb.onchange=()=>{for(const y of items)cb.checked?selected.add(y.id):selected.delete(y.id);draw()};const info=el('div',null,'hm-info');const title=el('button',x.title||'Untitled','hm-title');title.onclick=()=>openLesson(x);info.append(title,el('small',(labels[x.kind]||x.kind)+' · '+new Date(x.created*1000).toLocaleString()+(items.length>1?' · '+items.length+' attempts':'')));if(x.kind==='YouTube'){if(upgrade)upgrade.decorate(info,r,x);else if(x.lesson_version&&window.SpeakyLessonVersion){const meta=el('div',null,'lesson-version-meta');window.SpeakyLessonVersion.render(meta,x.lesson_version,lang,true);info.append(meta);}}window.SpeakyHubStudy?.decorateHistory(info,x);r.prepend(cb,info);if(items.length>1){const toggle=el('button',expanded.has(key)?'▴':'▾');toggle.setAttribute('aria-label','Expand or collapse attempts');toggle.onclick=()=>{expanded.has(key)?expanded.delete(key):expanded.add(key);draw()};r.append(toggle)}const menu=el('details',null,'hm-menu');const summary=el('summary','⋯');summary.setAttribute('aria-label','Lesson actions');const del=el('button',items.length>1?'Delete group':'Delete');del.disabled=deleting||restoring;del.onclick=()=>erase(items.map(y=>y.id));const actions=el('div',null,'hm-action-list');menu.append(summary,actions);if(x.kind==='YouTube'){const share=el('button',lang==='vi'?'Đăng lên Home':'Publish to Home');share.disabled=deleting||restoring;share.onclick=()=>publishVideo(x,menu);actions.append(share);if(window.SpeakyAuth?.role?.()==='admin'){const rights=el('button',lang==='vi'?'Bản quyền':'Copyright');rights.onclick=()=>{menu.open=false;window.SpeakyCopyright?.openLesson(x.id)};actions.append(rights)}}actions.append(del);r.append(menu);area.append(r)}
 for(const [key,items] of entries.slice(page*20,page*20+20)){const x=items[0],date=new Date(x.created*1000).toLocaleDateString();if(date!==day){day=date;area.append(el('h3',date,'hm-date'))}row(x,items,key);if(items.length>1&&expanded.has(key))for(const y of items)row(y,[y],y.id,true)}if(!entries.length)area.append(el('p','No matching lessons.'));const prev=el('button','Previous'),next=el('button','Next');prev.disabled=page===0;next.disabled=(page+1)*20>=entries.length;prev.onclick=()=>{page--;draw()};next.onclick=()=>{page++;draw()};footer.append(prev,el('small',`${rows.length} lessons · Page ${page+1} / ${Math.max(1,Math.ceil(entries.length/20))}`),next)}draw();
 }catch(e){panel.append(el('p',e.message))}
}
async function showReview(){const host=$('workspace'),panel=el('section',null,'everyday-panel');host.replaceChildren(panel);const dashboard=mode==='Dashboard';panel.append(el('h2',dashboard?'My English Journey':'Daily Review'));try{const d=await localAPI('/api/review');if(!panel.isConnected)return;if(dashboard){const metrics=el('div',null,'metrics');for(const [n,label] of [[d.total,'Saved expressions'],[d.easy,'Last rated Easy'],[d.lessons,'Saved lessons'],[d.due.length,'Due for review']]){const m=el('div');m.append(el('strong',String(n)),el('small',label));metrics.append(m)}panel.append(metrics,el('h3','Review activity · last 7 days'));for(let i=6;i>=0;i--){const day=new Date();day.setDate(day.getDate()-i);const label=day.toLocaleDateString();const count=d.events.filter(t=>new Date(t*1000).toLocaleDateString()===label).length;panel.append(el('p',label+' — '+count+' reviews'))}return}let i=0;const area=el('div');panel.append(area);function draw(){area.replaceChildren();if(i>=d.due.length){area.append(el('h3',i?'Review completed!':'No cards due'),el('p',i+' cards reviewed'));return}const w=d.due[i];area.append(el('small',`${i+1} / ${d.due.length}`));const card=el('button',null,'flashcard');card.append(el('h2',w.phrase),el('p',w.ipa||''),el('small','Tap to reveal'));area.append(card);const controls=el('div',null,'settings');let flipped=false;card.onclick=()=>{flipped=!flipped;card.replaceChildren(el('h2',flipped?w.meaning:w.phrase),el('p',flipped?w.example:w.ipa||''));controls.hidden=!flipped};for(const [rating,delay] of [['Again','10 min'],['Hard','1 day'],['Easy','3 days']]){const b=el('button',rating+' · '+delay);b.onclick=async()=>{for(const x of controls.children)x.disabled=true;try{await localAPI('/api/review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phrase:w.phrase,rating})});i++;draw()}catch(e){alert(e.message);for(const x of controls.children)x.disabled=false}};controls.append(b)}controls.hidden=true;area.append(controls)}draw()}catch(e){panel.append(el('p',e.message))}}

async function showGrammar(){
 const panel=el('section',null,'everyday-panel');$('workspace').replaceChildren(panel);panel.append(el('h2','📝 Grammar Practice'));
 const tools=el('div',null,'settings'), level=el('select'), kind=el('select');for(const x of ['Beginner','Intermediate','Advanced'])level.append(el('option',x));level.value=localStorage.getItem('speakyLevel')||'Intermediate';level.onchange=()=>localStorage.setItem('speakyLevel',level.value);for(const x of ['Fill in the blanks','Correction','Transformation','Free writing'])kind.append(el('option',x));tools.append(level,kind);panel.append(tools);
 const pattern=el('select');pattern.append(el('option','Keep + verb-ing'));panel.append(el('p','Grammar pattern · from your lessons'),pattern);const go=el('button','Generate exercise · AI','primary'), demo=el('button','Try free sample'), status=el('p','','note'), area=el('div'), notebook=el('section',null,'lesson');panel.append(go,demo,status,area,notebook);
 async function notes(){const d=await localAPI('/api/grammar');if(!panel.isConnected)return;const existing=new Set([...pattern.options].map(o=>o.value));for(const x of d.patterns){if(!existing.has(x.pattern)){pattern.append(el('option',x.pattern));existing.add(x.pattern)}}notebook.replaceChildren(el('h3','Grammar notebook'),el('p',`${d.attempts.filter(x=>x.correct).length} / ${d.attempts.length} correct attempts`));for(const x of d.attempts.slice(0,30))notebook.append(el('p',(x.correct?'✓ ':'✗ ')+x.pattern+' · '+x.answer));}
 async function record(p,a,c){await localAPI('/api/grammar/attempt',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pattern:p,answer:a,correct:c})});await notes()}
 async function ai(k,p,a=''){return localAPI('/api/grammar/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:k,pattern:p,answer:a,level:level.value,lang})})}
 function draw(q){area.replaceChildren();const card=el('article',null,'lesson');card.append(el('small',q.pattern),el('h3',q.question));const options=el('div',null,'grammar-options'), feedback=el('div');let selected='';for(const x of q.options){const b=el('button',x);b.onclick=()=>{selected=x;for(const o of options.children)o.classList.toggle('active',o===b);check.disabled=false};options.append(b)}const check=el('button','Check answer','primary');check.disabled=true;check.onclick=async()=>{check.disabled=true;const correct=selected===q.answer;try{await record(q.pattern,selected,correct);for(const b of options.children)b.disabled=true;feedback.replaceChildren(el('h3',correct?'✓ Correct!':'Answer: '+q.answer),el('p',q.explanation),el('p',q.example,'example'))}catch(e){status.textContent=e.message;check.disabled=false}};card.append(options,check,feedback);area.append(card)}
 demo.onclick=()=>{status.textContent='Free sample · Intermediate';draw({pattern:'Keep + verb-ing',question:'My mate keeps _____ off in front of that girl.',options:['show','showing','to show','showed'],answer:'showing',explanation:lang==='vi'?'Sau keep, dùng động từ dạng V-ing.':'Use the -ing form after keep.',example:'He keeps interrupting me during meetings.'})};
 go.onclick=async()=>{const k=kind.value,p=pattern.value;status.textContent='';area.replaceChildren();if(k==='Free writing'){const card=el('article',null,'lesson'),input=el('textarea');input.rows=3;input.maxLength=3000;input.placeholder='Write your own sentence…';const check=el('button','Get AI feedback','primary'),out=el('div');card.append(el('h3',p),input,check,out);area.append(card);check.onclick=async()=>{if(!input.value.trim())return;check.disabled=true;const a=input.value.trim();try{const d=await ai(k,p,a);await record(p,a,d.correct);out.replaceChildren(el('h3',d.feedback),el('p',d.improved,'example'),el('p',d.explanation))}catch(e){out.textContent=e.message}finally{check.disabled=false}};return}go.disabled=true;demo.disabled=true;status.textContent='Generating…';try{draw(await ai(k,p));status.textContent=''}catch(e){status.textContent=e.message}finally{go.disabled=false;demo.disabled=false}};
 try{await notes()}catch(e){status.textContent=e.message}
}

function showConversation(restored=null){
 const panel=el('section',null,'everyday-panel');$('workspace').replaceChildren(panel);panel.append(el('h2','💬 Conversation Coach'),el('p','Australian English · Answer + Reason + Detail'));
 const topic=el('input');topic.placeholder='Topic, e.g. Working from home';topic.maxLength=1000;topic.value=restored?.topic||'';
 const level=el('select');for(const l of ['Beginner','Intermediate','Advanced'])level.append(el('option',l));level.value=restored?.level||localStorage.getItem('speakyLevel')||'Intermediate';
 const start=el('button','Start conversation','primary'),status=el('p','','note'),area=el('div');panel.append(topic,level,start,status,area);
 let session=restored, pending=false;
 function expression(item){const row=el('div',null,'everyday-sentence'),body=el('div',null,'sentence-body'),actions=el('div',null,'sentence-actions');const strong=el('strong');const terms=(item.highlights||[]).filter(x=>typeof x==='string'&&x.trim()).sort((a,b)=>b.length-a.length);let rest=item.text||'';while(rest.length){let hit=-1,term='';for(const x of terms){const i=rest.toLowerCase().indexOf(x.toLowerCase());if(i>=0&&(hit<0||i<hit)){hit=i;term=x}}if(hit<0){strong.append(document.createTextNode(rest));break}strong.append(document.createTextNode(rest.slice(0,hit)),el('mark',rest.slice(hit,hit+term.length)));rest=rest.slice(hit+term.length)}body.append(strong,el('p',item.meaning||'','translation'));if(item.example)body.append(el('p',item.example,'example'));const sound=el('button','🔊'),save=el('button',saved.some(w=>w.phrase===item.text)?'✓ Saved':'＋ Save');sound.onclick=()=>{const u=new SpeechSynthesisUtterance(item.text);u.lang='en-AU';speechSynthesis.cancel();speechSynthesis.speak(u)};save.onclick=async()=>{save.disabled=true;try{await localAPI('/api/vocabulary',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phrase:item.text,meaning:item.meaning||'',category:'Expression',context:'Conversation',example:item.example||item.text})});await refreshBook();save.textContent='✓ Saved'}catch(e){status.textContent=e.message}finally{save.disabled=false}};actions.append(sound,save);row.append(body,actions);return row}
 function draw(){area.replaceChildren();if(!session)return;for(const t of session.turns){const card=el('article',null,'lesson'),d=t.feedback;card.append(el('small','AI Mate'),el('h3',t.question),el('p',t.answer,'conversation-user'),el('h3','① Your improved answer'),expression({text:d.improved,meaning:d.meaning,highlights:(d.expressions||[]).map(x=>x?.text)}),el('p',d.praise),el('p',d.explanation),el('h4','Answer + Reason + Detail'));for(const k of ['answer','reason','detail'])card.append(el('small',k.toUpperCase()),el('p',d.structure[k]||'Not included'));if(Number.isInteger(d.answer_level)&&d.answer_level>=0&&d.answer_level<=4){const dev=el('section',null,'answer-development');dev.append(el('h3',d.answer_level===0?'Natural short reply':'Answer Level '+d.answer_level+' / 4'));if(d.answer_level>0){dev.append(el('small','Target: Level 3 · Answer + Reason + Detail'));for(const k of ['answer','reason','detail'])if(typeof d.development?.[k]==='string'&&d.development[k])dev.append(el('h4',k.toUpperCase()+' · Suggested'),el('p',d.development[k]));if(d.development?.complete)dev.append(el('h4','Complete Level 3 Answer · Suggested'),expression({text:d.development.complete,meaning:d.development.meaning,highlights:(d.expressions||[]).map(x=>x?.text)}))}card.append(dev)}card.append(el('h3','② Independent model answer'),expression({text:d.independent,meaning:d.independent_meaning,highlights:(d.expressions||[]).map(x=>x?.text)}));for(const x of d.expressions||[])if(x&&typeof x.text==='string')card.append(expression(x));area.append(card)}
 const card=el('article',null,'lesson');card.append(el('small','AI Mate'),el('h3',session.current.question));const builder=el('details',null,'answer-builder');builder.append(el('summary','💡 Answer Builder — Help me think'));const hints=el('div',null,'conversation-angles'),chosen=el('p','','note');for(const a of session.current.angles){const b=el('button',a.title);b.onclick=()=>{chosen.textContent=a.hint};hints.append(b)}builder.append(hints,chosen,el('p','Answer: What do you think? · Reason: Why? · Detail: Give an example.'));card.append(builder);const input=el('textarea');input.rows=4;input.maxLength=4000;input.placeholder='Your answer in English…';const send=el('button','Send answer','primary');send.disabled=session.turns.length>=30;card.append(input,send);area.append(card);send.onclick=()=>{if(input.value.trim())request(input.value.trim(),send)};
 }
 async function request(answer,button){if(pending)return;const t=answer?session.topic:topic.value.trim();if(!t)return;pending=true;start.disabled=true;button.disabled=true;status.textContent='Generating…';try{const r=await speakyFetch('/api/conversation',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({topic:t,level:answer?session.level:level.value,lang,turns:answer?session.turns:[],question:answer?session.current.question:'',answer,history_id:answer?session.history_id:''})});const d=await r.json();if(!r.ok)throw Error(typeof d.detail==='string'?d.detail:'Request failed');session=d;if(panel.isConnected){draw();status.textContent='Saved to History'}}catch(e){status.textContent=e.message}finally{pending=false;start.disabled=false;button.disabled=false}}
 start.onclick=()=>request('',start);draw();
}

$('aiSettings').onclick=async()=>{if(window.SpeakyAuth.role()!=='admin')return;
 const old=document.getElementById('engineDialog');if(old)old.remove();
 const dialog=el('dialog');dialog.id='engineDialog';dialog.className='engine-dialog';document.body.append(dialog);
 const close=el('button','Close');close.onclick=()=>dialog.close();dialog.append(el('h2','AI Settings'),close);dialog.showModal();
 try{const d=await localAPI('/api/ai-settings');const select=el('select');for(const key of ['openai','gemini','luna']){const opt=el('option',key+' · '+d.models[key]+(d[key]?'':' (not configured)'));opt.value=key;opt.disabled=!d[key];select.append(opt)}select.value=['gemini','luna'].includes(localStorage.getItem('speakyEngine'))?localStorage.getItem('speakyEngine'):'openai';const save=el('button','Save engine','primary');save.onclick=()=>{if(!d[select.value])return;localStorage.setItem('speakyEngine',select.value);dialog.close()};dialog.append(el('p','Text analysis engine · audio transcription remains OpenAI · YouTube uses Luna independently'),select,save,el('h3','AI usage since V5.1'));for(const x of d.usage)dialog.append(el('p',`${x.engine} / ${x.model}: ${x.calls} calls · input ${x.input??'unknown'} · output ${x.output??'unknown'} · total ${x.total??'unknown'} tokens`));const luna=d.usage.filter(x=>x.model==='gpt-6-luna');dialog.append(el('h3','Estimated Luna generation cost'),el('p','$'+luna.reduce((sum,x)=>sum+((x.input||0)*0.1+(x.output||0)*0.5)/1000000,0).toFixed(5)+' USD · cumulative · excludes Supadata and other models'));dialog.append(el('p','Reported generation tokens (including YouTube media input); OpenAI transcription and exact billing not included.'))}catch(e){dialog.append(el('p',e.message))}
};

function showYouTube(restored = null, discoverySelection = null) {
 const admin=()=>window.SpeakyAuth?.role()==='admin';
 const maxClip=()=>admin()&&video?.media_source!=='omny'?Infinity:300;
 const host = $('workspace');
 host.replaceChildren();
 const panel = el('section', null, 'everyday-panel');
 host.append(panel);
 panel.append(el('h2', '▶ YouTube Learning'));

 const input = el('input');
 input.type = 'url';
 input.placeholder = 'Dán link YouTube hoặc Omny.fm…';
 input.style.width = '100%';
 input.setAttribute('aria-label', 'YouTube or Omny.fm URL');
 const load = el('button', 'Tải thời lượng');
 load.type = 'button';
 const loadRow = el('div', null, 'youtube-clip-actions');
 loadRow.append(input, load);
 if(admin()){const checkCopyright=el('button',lang==='vi'?'Kiểm tra bản quyền':'Check copyright');checkCopyright.type='button';checkCopyright.onclick=()=>window.SpeakyCopyright?.openURL(input.value.trim());loadRow.append(checkCopyright);}

 const picker = el('section', null, 'youtube-clip-picker');
 picker.hidden = true;
 const timeline = el('div', null, 'youtube-clip-track');
 function handle(label) {
  const slider = el('input');
  slider.type = 'range';
  slider.min = '0';
  slider.step = '1';
  slider.setAttribute('aria-label', label);
  timeline.append(slider);
  return slider;
 }
 const first = handle('Mốc bắt đầu');
 const last = handle('Mốc kết thúc');
 const scale = el('div', null, 'youtube-clip-scale');
 const limit = el('span');
 scale.append(el('span', '00:00'), limit);
 const times = el('div', null, 'youtube-clip-times');
 function timeField(title) {
  const label = el('label', title);
  const field = el('input');
  field.type = 'text';
  field.placeholder = 'mm:ss';
  label.append(field);
  times.append(label);
  return field;
 }
 const startField = timeField('Bắt đầu');
 const endField = timeField('Kết thúc');
 const duration = el('output');
 const durationLabel = el('div', 'Thời lượng');
 durationLabel.append(duration);
 times.append(durationLabel);

 const actions = el('div', null, 'youtube-clip-actions');
 const preview = el('button', '▶ Xem đoạn đã chọn');
 const go = el('button', 'Tạo bài học', 'primary');
 const addCategory=el('button',lang==='vi'?'+ Thêm vào Category':'+ Add to Category','youtube-add-category');
 addCategory.type='button';
 addCategory.hidden=true;
 addCategory.disabled=true;
 addCategory.title=lang==='vi'?'Chọn chủ đề và đăng bài học đã lưu lên Home':'Choose topics and publish the saved lesson to Home';
 const full=el('button','Select full video');full.type='button';full.hidden=true;
 times.append(full);
 actions.append(preview,go,addCategory);
 const rangeNotice=el('p');
 const smartRow=el('div',null,'youtube-clip-actions');
 const smartButton=el('button',lang==='vi'?'✦ AI đề xuất 60 giây':'✦ AI suggest 60 seconds');
 smartButton.type='button';
 const smartNote=el('p','','note');smartNote.setAttribute('role','status');smartNote.setAttribute('aria-live','polite');
 const smartChoices=el('div',null,'youtube-clip-actions');
 smartChoices.hidden=true;
 smartRow.append(smartButton,smartNote);
 smartRow.append(smartChoices);
 picker.append(el('h3', 'Chọn đoạn video'),rangeNotice,smartRow,timeline,scale,times,actions);
 const status = el('p', '', 'note');
 status.setAttribute('role', 'status');
 const media = el('div', null, 'youtube-clip-media');
 const geminiCheck=el('button',lang==='vi'?'Kiểm tra kết nối Gemini':'Check Gemini access');geminiCheck.type='button';geminiCheck.hidden=true;
 geminiCheck.onclick=async()=>{
  geminiCheck.disabled=true;
  try{
   const r=await speakyFetch('/api/admin/gemini-caption-check');
   const d=await r.json();if(!r.ok)throw Error(typeof d.detail==='string'?d.detail:'Could not check Gemini.');
   if(panel.isConnected)status.textContent=d.model+' · '+d.detail;
  }catch(e){if(panel.isConnected)status.textContent=e.message}
  finally{geminiCheck.disabled=false}
 };
 panel.append(loadRow, picker, status, geminiCheck, media);

 let video = null;
 let start = 0;
 let end = 0;
 let loading = false;
 let generating = false;
 let savedLesson = null;
 let smartRevision=0;
 let smartPending=false;
 let smartJob=null;
 let smartOptions=[];
 function clearSmartOptions(){smartOptions=[];smartChoices.replaceChildren();smartChoices.hidden=true;}
 function paintSmartOptions(){
  smartChoices.replaceChildren();
  smartChoices.hidden=!smartOptions.length;
  for(const [i,item] of smartOptions.entries()){
   const chosen=start===item.start&&end===item.end;
   const label=(i===0?smartText('Trọng tâm','Top clip'):smartText('Thay thế ','Alternative ')+i)+' · '+format(item.start)+'–'+format(item.end);
   const button=el('button',label,chosen?'primary':undefined);button.type='button';
   button.title=item.reason||'';
   button.setAttribute('aria-pressed',String(chosen));
   button.disabled=generating;
   button.onclick=()=>{
    if(!video||generating||loading)return;
    invalidateSmart();
    start=item.start;end=item.end;refreshSelection();paintSmartOptions();
    smartNote.textContent=label+(item.reason?' · '+item.reason:'');
   };
   smartChoices.append(button);
  }
 }
 const smartText=(vi,en)=>lang==='vi'?vi:en;
 function cancelSmartJob(id){
  if(/^[a-f0-9]{32}$/.test(id||''))void speakyFetch('/api/smart-clip/'+encodeURIComponent(id)+'/cancel',{method:'POST'}).catch(()=>{});
 }
 function invalidateSmart(message=''){
  if(smartJob){cancelSmartJob(smartJob);smartJob=null;}
  smartRevision++;
  smartPending=false;
  smartButton.disabled=go.disabled=generating;
  smartNote.textContent=message;
  paintSmartOptions();
 }
 async function recommendSmart(){
  if(!video||smartPending||generating)return;
  const selected=video,revision=++smartRevision;
  clearSmartOptions();
  smartPending=true;smartButton.disabled=go.disabled=true;
  smartNote.textContent=smartText('AI đang tìm 60 giây trọng tâm. Vẫn có thể tự chỉnh đoạn.','AI is finding a key 60-second clip. You can still edit the range.');
  try{
   let result=await post('/api/smart-clip',{url:selected.url,duration:selected.end,lang,...(selected.media_source==='omny'?{omny_asset:selected.omny_asset}:{})});
   const active=()=>panel.isConnected&&video===selected&&revision===smartRevision&&!generating;
   if(!active()){
    if(result.status==='running'&&(video!==selected||!smartPending||!panel.isConnected))cancelSmartJob(result.job_id);
    return;
   }
   if(result.status==='running'){
    const job=result.job_id;
    if(!/^[a-f0-9]{32}$/.test(job||''))throw Error('Invalid Smart Clip job.');
    smartJob=job;
    while(active()){
     await new Promise(resolve=>setTimeout(resolve,3000));
     if(!active()){if(!panel.isConnected)cancelSmartJob(job);return;}
     const r=await speakyFetch('/api/smart-clip/'+encodeURIComponent(job));
     const state=await r.json();
     if(!active())return;
     if(!r.ok||state.status==='failed'||state.status==='cancelled')throw Error(typeof state.detail==='string'?state.detail:'Smart Clip review interrupted.');
     if(state.status==='complete'){smartJob=null;result=state.result;break;}
     if(state.status!=='running')throw Error('Invalid Smart Clip status.');
     const reviewed=Math.max(0,Math.min(selected.end,Number(state.reviewed)||0));
     smartNote.textContent=state.phase==='ranking'?smartText('Đã rà soát toàn bộ · Đang xếp hạng các đoạn…','Full source reviewed · Ranking clips…'):
      smartText('Đang rà soát toàn bộ · ','Reviewing full source · ')+format(reviewed)+' / '+format(selected.end)+smartText(' · Có thể tự chỉnh.',' · Manual selection available.');
    }
   }
   if(!active())return;
   const expected=Math.min(60,selected.end);
   const valid=x=>x&&Number.isInteger(x.start)&&Number.isInteger(x.end)&&x.start>=0&&x.end<=selected.end&&x.end-x.start===expected;
   if(!valid(result)||result.duration!==selected.end||!['short','full'].includes(result.method)||
      (result.method==='full'&&result.scanned_seconds!==selected.end)||
      !Array.isArray(result.alternatives)||result.alternatives.length>2)throw Error('Invalid Smart Clip response');
   const rows=[result,...result.alternatives];
   for(let i=0;i<rows.length;i++){
    if(!valid(rows[i])||rows.slice(0,i).some(p=>p.start<rows[i].end&&rows[i].start<p.end))throw Error('Invalid Smart Clip alternatives');
   }
   smartOptions=rows.map(x=>({start:x.start,end:x.end,reason:typeof x.reason==='string'?x.reason:''}));
   start=result.start;end=result.end;refreshSelection();paintSmartOptions();
   const prefix=result.method==='short'?smartText('Video ngắn: chọn toàn bộ.','Short source: entire clip selected.'):
    smartText('AI đề xuất ','AI suggests ')+format(start)+'–'+format(end)+smartText(' · Đã rà soát toàn bộ.',' · Entire source reviewed.');
   const ranking=result.ranking==='local_scores'&&result.reviewed_windows>1?smartText(' · Xếp theo điểm từng vùng.',' · Ranked by regional scores.'):'';
   smartNote.textContent=prefix+ranking+(typeof result.reason==='string'?' '+result.reason:'')+
    (result.method==='full'&&rows.length<3?smartText(' · Không đủ 3 đoạn riêng biệt phù hợp.',' · Fewer than three suitable distinct clips.'):'');
  }catch(error){
   if(panel.isConnected&&video===selected&&revision===smartRevision)
    smartNote.textContent=smartText('Chưa có đề xuất AI. Anh vẫn có thể chọn đoạn thủ công hoặc thử lại.','No AI recommendation available. Adjust manually or try again.')+(error.message?' '+error.message:'');
  }finally{
   if(revision===smartRevision){smartJob=null;smartPending=false;smartButton.disabled=go.disabled=generating;}
  }
 }
 smartButton.onclick=recommendSmart;

 function clearCategory(){
  geminiCheck.hidden=true;
  savedLesson=null;
  addCategory.hidden=true;
  addCategory.disabled=true;
 }
 function setCategory(data){
  if(!/^[a-f0-9]{32}$/.test(data.history_id||'')||!window.SpeakyCommunityHome?.publishFromHistory)return;
  const suggested=data.analysis?.community_topics||[];
  const discoveryTopic=admin()&&discoverySelection?.url===input.value.trim()?discoverySelection.topic:null;
  savedLesson={id:data.history_id,kind:'YouTube',title:data.title||data.media_title||'Untitled',topics:[...new Set([...(discoveryTopic?[discoveryTopic]:[]),...suggested])].slice(0,3)};
  addCategory.hidden=false;
  addCategory.disabled=false;
 }
 addCategory.onclick=()=>{
  if(!savedLesson||generating||addCategory.disabled||!panel.isConnected)return;
  window.SpeakyCommunityHome?.publishFromHistory(panel,savedLesson);
 };

 function format(seconds) {
  const pad = n => String(n).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  return (hours ? pad(hours) + ':' : '') + pad(Math.floor(seconds / 60) % 60) + ':' + pad(seconds % 60);
 }
 function parse(value) {
  const parts = value.trim().split(':');
  if (!/^\d{1,6}(?::[0-5]\d){1,2}$/.test(value.trim())) return NaN;
  return parts.reduce((seconds, part) => seconds * 60 + Number(part), 0);
 }
 function renderRange() {
  first.max = last.max = String(video.end);
  full.hidden=video.end>maxClip();
  rangeNotice.textContent=maxClip()===Infinity
   ?(lang==='vi'?'Admin: không giới hạn thời lượng trong FluenBee. Phân tích đoạn đã chọn một lần, lưu thành một bài học (phụ thuộc giới hạn Gemini/AI).':'Admin: no FluenBee duration limit. One selection, one lesson (subject to AI provider limits).')
   :(lang==='vi'?'Chọn tối đa 5 phút (300 giây). Toàn bộ đoạn được phân tích một lần và lưu thành một bài học.':'Select up to 5 minutes (300 seconds). The entire selection is analysed once and saved as one lesson.');
  full.textContent=video.media_source==='omny'?'Select full podcast':'Select full video';
  first.value = String(start);
  last.value = String(end);
  first.setAttribute('aria-valuetext', format(start));
  last.setAttribute('aria-valuetext', format(end));
  timeline.style.setProperty('--clip-start', (start / video.end * 100) + '%');
  timeline.style.setProperty('--clip-end', (end / video.end * 100) + '%');
  startField.value = format(start);
  endField.value = format(end);
  duration.value = format(end - start);
  limit.textContent = format(video.end) + (video.timeline_source==='supadata_native'?' · hết phụ đề':video.media_source==='omny'?' · thời lượng podcast':' · thời lượng video');
  preview.textContent=video.media_source==='omny'?'▶ Nghe đoạn đã chọn':'▶ Xem đoạn đã chọn';
  picker.firstElementChild.textContent=video.media_source==='omny'?'Chọn đoạn podcast':'Chọn đoạn video';
 }
 function setRange(edge, value) {
  if (!video || !Number.isFinite(value)) return;
  if (edge === 'start') {
   start = Math.min(video.end - 1, Math.max(0, value));
   end = Math.max(start + 1, Math.min(end, start + maxClip()));
  } else {
   end = Math.max(1, Math.min(video.end, value));
   start = Math.min(end - 1, Math.max(start, end - maxClip()));
  }
  invalidateSmart(smartText('Đã điều chỉnh đoạn thủ công.','Range adjusted manually.'));
  refreshSelection();
 }
 function refreshSelection(){
  clearCategory();
  window.SpeakyListeningLab?.dispose();
  clearMedia();
  $('results')?.remove();
  status.textContent='';
  renderRange();
 }
 full.onclick=()=>{if(!video||generating||video.end>maxClip())return;start=0;setRange('end',video.end)};
 first.oninput = () => setRange('start', Number(first.value));
 last.oninput = () => setRange('end', Number(last.value));
 for (const [field, edge] of [[startField, 'start'], [endField, 'end']]) {
  field.onchange = () => {
   const value = parse(field.value);
   if (!Number.isFinite(value)) {
    renderRange();
    status.textContent = 'Nhập mốc theo mm:ss hoặc hh:mm:ss.';
   } else {
    setRange(edge, value);
   }
  };
  field.onkeydown = event => { if (event.key === 'Enter') field.blur(); };
 }

 function clearMedia(){
  media.querySelector('audio')?.pause();
  media.replaceChildren();
  media.classList.remove('omny-media');
 }
 function podcastPlayer(data, savedClip=false, autoplay=false){
  clearMedia();media.classList.add('omny-media');
  const info=el('div',null,'omny-player-info');
  const icon=el('div','♫','omny-player-icon');
  info.append(icon,el('small','OMNY.FM · PODCAST'),el('strong',data.media_title||data.title||'Podcast'));
  const audio=el('audio');
  audio.id='youtubePlayer';audio.controls=true;audio.preload='metadata';
  const selectedPreview=!savedClip&&Boolean(data.omny_asset)&&end>start;
  audio.dataset.offset=String(savedClip?data.clip_start:selectedPreview?start:0);
  audio.setAttribute('aria-label','Podcast audio');
  audio.src=savedClip?'/api/history/'+encodeURIComponent(data.history_id)+'/audio':data.audio_url+(selectedPreview?'?start='+start+'&end='+end:'');
  if(selectedPreview)audio.addEventListener('error',()=>{if(audio.isConnected)status.textContent='Không phát được đoạn podcast. Hãy thử Tải thời lượng lại.';},{once:true});
  media.append(info,audio);
  youtubeController(audio).then(controller=>{
   if(!audio.isConnected)return;
   if(autoplay)controller.play(start,end,false,true);
  }).catch(()=>{});
  return audio;
 }
 function player(id, from, to, autoplay = false) {
  const frame = el('iframe');
  frame.id = 'youtubePlayer';
  frame.dataset.videoId = id;
  frame.title = 'Xem đoạn video';
  frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  frame.allowFullscreen = true;
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  frame.src = youtubeClipURL(id, from, to, autoplay);
  clearMedia();media.append(frame);
 }
 function display(data, reusePlayer = false) {
  if(data.media_source==='omny')podcastPlayer(data,true);
  else if (!reusePlayer) player(data.youtube_id, data.clip_start, data.clip_end);
  const range = Number.isInteger(data.clip_start) ? ' · ' + format(data.clip_start) + '–' + format(data.clip_end) : '';
  const source=data.transcript_source==='gemini_audio'?'Gemini (mốc ước lượng)':data.transcript_source==='supadata_native'?'Supadata'+(data.transcript_fallback_reason?' (dự phòng)':''):data.transcript_source==='openai_transcribe'?'OpenAI (dự phòng)':data.transcript_source==='mixed'?'Gemini / Supadata (nhiều nguồn)':'Phụ đề đã lưu';
  const reason=data.transcript_fallback_reason==='supadata_not_configured'?' · Chưa có SUPADATA_API_KEY':data.transcript_fallback_reason==='supadata_unavailable'?' · Không có phụ đề gốc phù hợp':data.transcript_fallback_reason==='gemini_not_configured'?' · Chưa có GEMINI_API_KEY':data.transcript_fallback_detail?' · '+data.transcript_fallback_detail:'';
  const edgeWarning = data.caption_edge_excluded ? ' · Bỏ '+data.caption_edge_excluded+' dòng ngoài đoạn; cần kiểm tra đầu/cuối' : data.caption_edge_clipped ? ' · Đã điều chỉnh mốc phụ đề ở ranh giới' : '';
  status.textContent = (data.reviewed_lesson?(lang==='vi'?'Bài học cộng đồng':'Community lesson'):'Đã lưu bài học') + range + (window.SpeakyAuth?.role?.()==='admin'?' · '+(data.segments?.length||0)+' dòng phụ đề · Nguồn: '+source+reason+edgeWarning:'');
  showResults(data);
  setCategory(data);
 }
 async function post(path, body) {
  const response = await speakyFetch(path, {
   method: 'POST',
   headers: { 'Content-Type': 'application/json' },
   body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw Error(typeof data.detail === 'string' ? data.detail : 'Yêu cầu không thành công.');
  return data;
 }
 input.oninput = () => {
  clearSmartOptions();
  invalidateSmart();
  video = null;
  picker.hidden = true;
  clearCategory();
  window.SpeakyListeningLab?.dispose();
  clearMedia();
  $('results')?.remove();
  status.textContent = '';
 };
 input.onkeydown = event => { if (event.key === 'Enter') load.click(); };
 load.onclick = async () => {
  const url = input.value.trim();
  if (!url || loading || generating) return;
  clearCategory();
  clearSmartOptions();
  invalidateSmart();
  video=null;
  picker.hidden=true;
  loading = true;
  load.disabled = true;
  status.textContent = 'Đang tải audio và kiểm tra thời lượng…';
  try {
   const identity = await post('/api/youtube/timeline?prefer_player=true', { url });
   if (!panel.isConnected || input.value.trim() !== url) return;
   let data;
   let metadataFrame=null;
   if(identity.media_source==='omny'){
    if(!identity.omny_asset||!Number.isInteger(identity.end))throw Error('Chưa nhận được audio từ máy chủ. Hãy thử tải lại.');
    data=identity;
   }else{
   try{
    player(identity.youtube_id,null,null,false);
    metadataFrame=media.firstElementChild;
    const controller=await youtubeController(metadataFrame);
    // getDuration() may be zero until the player has loaded its metadata.
    for(let i=0;i<16&&metadataFrame.isConnected;i++){
     if(!panel.isConnected||input.value.trim()!==url)return;
     const seconds=controller.duration();
     if(Number.isFinite(seconds)&&seconds>0){
      data={...identity,end:Math.ceil(seconds)};break;
     }
     await new Promise(resolve=>setTimeout(resolve,250));
    }
   }catch{/* No transcript provider is used to estimate the video duration. */}
   finally{if(metadataFrame&&media.firstElementChild===metadataFrame)media.replaceChildren()}
   if(!panel.isConnected||input.value.trim()!==url)return;
   if(!data)throw Error(lang==='vi'?'Không đọc được thời lượng từ trình phát YouTube. Hãy tải lại hoặc thử link khác.':'Could not read the YouTube player duration. Reload or try another link.');
   }
   if (!panel.isConnected || input.value.trim() !== url) return;
   if (!Number.isInteger(data.end) || data.end < 1) throw Error('Nguồn phát chưa có thời lượng hợp lệ.');
   video = { ...data, url };
   start = 0;
   end = Math.min(60, video.end);
   picker.hidden = false;
   renderRange();
   status.textContent = data.media_source==='omny'?'Đã tải podcast Omny.fm · '+format(data.end):'';
   // Do not block manual selection or create a lesson on recommendation.
   if(video.end<=60){
    smartNote.textContent=smartText('Nguồn ngắn: chọn toàn bộ, không cần gọi AI.','Short source: entire clip selected; no AI call needed.');
   }else void recommendSmart();
  } catch (error) {
   if (input.value.trim() === url) status.textContent = error.message;
  } finally {
   loading = false;
   load.disabled = false;
  }
 };
 preview.onclick = () => {
  if (video) {
   if(smartPending)invalidateSmart(smartText('Đang xem đoạn đã chọn; không tự thay đổi mốc.','Previewing selection; range will not change automatically.'));
   const labWasOpen=Boolean(document.querySelector('.ll-root'));
   if(labWasOpen) window.SpeakyListeningLab?.dispose();
   if(video.media_source==='omny')podcastPlayer(video,false,true);else player(video.youtube_id, start, end, true);
   if(labWasOpen) $('results')?.querySelector('.result-tabs button')?.click();
  }
 };
 go.onclick = async () => {
  if (!video || busy || loading || generating) return;
  const selected = video;
  const range = { start, end };
  if(smartPending)invalidateSmart(smartText('Đã chọn đoạn để tạo bài học.','Selection confirmed for lesson.'));
  if(range.end-range.start>maxClip()||range.end<=range.start){status.textContent='Invalid lesson duration.';return}
  const selectedLevel='Intermediate', selectedLang=lang;
  clearCategory();
  full.disabled=preview.disabled=smartButton.disabled=true;
  busy = generating = true;
  paintSmartOptions();
  go.disabled = input.disabled = load.disabled = first.disabled = last.disabled = startField.disabled = endField.disabled = true;
  media.querySelector('audio')?.pause();
  status.textContent = (selectedLang==='vi'?'Đang phân tích toàn bộ đoạn ':'Analysing the full selection ')+format(range.start)+'–'+format(range.end)+'…';
  window.SpeakyListeningLab?.dispose();
  $('results')?.remove();
  try {
   const body={url:selected.url,lang:selectedLang,level:selectedLevel,start:range.start,end:range.end,...(selected.media_source==='omny'?{omny_asset:selected.omny_asset}:{})};
   let data;
   if(admin()&&selected.media_source!=='omny'&&range.end-range.start>300){
    const job=await post('/api/admin/video-jobs',body);
    if(!/^[a-f0-9]{32}$/.test(job.id||''))throw Error('Invalid response from video job.');
    for(;;){
     if(!panel.isConnected||video!==selected)return;
     const r=await speakyFetch('/api/admin/video-jobs/'+job.id);
     const state=await r.json();
     if(!r.ok||state.status==='failed')throw Error(typeof state.detail==='string'?state.detail:'Video analysis failed. Check History before retrying.');
     if(state.status==='complete'){data=state.lesson;break}
     if(state.status!=='running')throw Error('Unexpected video job status. Check History before retrying.');
     status.textContent=(selectedLang==='vi'?'Đang phân tích toàn bộ đoạn ':'Analysing full selection ')+format(range.start)+'–'+format(range.end)+(selectedLang==='vi'?' · đang xử lý trên server…':' · processing on server…');
     await new Promise(resolve=>setTimeout(resolve,3000));
    }
   }else data=await post('/api/youtube',body);
   if(panel.isConnected&&video===selected){
    if(!data.history_id||data.clip_start!==range.start||data.clip_end!==range.end)throw Error('Server did not return the complete selection.');
    display(data,Boolean(media.firstElementChild));
   }
  } catch (error) {
   status.textContent = error.message;
   geminiCheck.hidden=!(admin()&&/Gemini HTTP (401|402|403|404)|Gemini.*configured/i.test(error.message));
   if(selected.media_source==='omny'&&/hết hạn|tải lại thời lượng/i.test(error.message)){
    video=null;picker.hidden=true;clearMedia();
   }
  } finally {
   busy = generating = false;
   paintSmartOptions();
   full.disabled=preview.disabled=smartButton.disabled=false;
   go.disabled = input.disabled = load.disabled = first.disabled = last.disabled = startField.disabled = endField.disabled = false;
  }
 };
 if (restored) {
  input.value = restored.media_url||restored.youtube_url;
  display(restored);
 }else if(admin()&&/^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/.test(discoverySelection?.url||'')){
  input.value=discoverySelection.url;
  status.textContent=lang==='vi'?'Đã chọn video từ Trending. Tải thời lượng rồi chọn đoạn để tạo bài học.':'Trending video selected. Load duration and choose a clip to create a lesson.';
 }
}

function youtubeClipURL(id, start, end, autoplay = false) {
 const url = new URL('https://www.youtube.com/embed/' + encodeURIComponent(id));
 url.searchParams.set('enablejsapi', '1');
 url.searchParams.set('origin', window.location.origin);
 if (Number.isInteger(start)) url.searchParams.set('start', String(start));
 if (Number.isInteger(end)) url.searchParams.set('end', String(end));
 if (autoplay) url.searchParams.set('autoplay', '1');
 return url.href;
}

let youtubeAPI;
const youtubeControllers = new WeakMap();

function loadYouTubeAPI() {
 if (window.YT?.Player) return Promise.resolve(window.YT);
 if (youtubeAPI) return youtubeAPI;
 youtubeAPI = new Promise((resolve, reject) => {
  const script = document.createElement('script');
  script.src = 'https://www.youtube.com/iframe_api';
  const previous = window.onYouTubeIframeAPIReady;
  const timer = setTimeout(() => fail(), 12000);
  function fail() {
   clearTimeout(timer);
   if (window.onYouTubeIframeAPIReady === ready) window.onYouTubeIframeAPIReady = previous;
   script.remove();
   reject(Error('Không tải được trình phát YouTube. Hãy thử lại.'));
  }
  function ready() {
   clearTimeout(timer);
   window.onYouTubeIframeAPIReady = previous;
   resolve(window.YT);
   if (typeof previous === 'function') previous();
  }
  window.onYouTubeIframeAPIReady = ready;
  script.onerror = fail;
  document.head.append(script);
 }).catch(error => {
  youtubeAPI = null;
  throw error;
 });
 return youtubeAPI;
}

const podcastControllers=new WeakMap();
function podcastController(audio){
 const cached=podcastControllers.get(audio);if(cached)return cached;
 const offset=Number(audio.dataset.offset)||0;
 let selection=null,watcher=null,stateWatcher=null,rewinding=false;
 const position=()=>offset+audio.currentTime;
 const seek=seconds=>{
  const local=Math.max(0,seconds-offset);
  audio.currentTime=Number.isFinite(audio.duration)?Math.min(local,audio.duration):local;
 };
 const signal=()=>stateWatcher?.(audio.paused?2:1);
 const fail=()=>audio.dispatchEvent(new Event('spokey-player-error'));
 const play=()=>{try{const p=audio.play();p?.catch(fail)}catch{fail()}};
 function bounds(start,end,repeat,strict){
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)throw Error('Mốc phát không hợp lệ.');
  selection={start,end,repeat:Boolean(repeat),strict:Boolean(strict)};
 }
 const controller={
  watch(listener){watcher=listener},
  watchState(listener){stateWatcher=listener},
  pause(keepRange=false){if(!keepRange)selection=null;audio.pause()},
  cue(start,end,strict=false){audio.pause();bounds(start,end,false,strict);seek(start)},
  setRate(rate){try{audio.playbackRate=rate;return true}catch{return false}},
  position,
  duration(){return audio.duration},
  resume(start,end,strict=false){
   bounds(start,end,false,strict);
   if(position()<start||position()>=end-.05)seek(start);
   play();
  },
  play(start,end,repeat=false,strict=false){bounds(start,end,repeat,strict);seek(start);play()},
  stopRepeat(){if(selection)selection.repeat=false},
 };
 const ended=()=>{
  if(selection?.repeat){seek(selection.start);play()}else signal();
 };
 audio.addEventListener('play',signal);audio.addEventListener('pause',signal);
 audio.addEventListener('ended',ended);audio.addEventListener('error',fail);
 const timer=setInterval(()=>{
  if(!audio.isConnected){
   clearInterval(timer);audio.pause();audio.removeEventListener('play',signal);audio.removeEventListener('pause',signal);audio.removeEventListener('ended',ended);audio.removeEventListener('error',fail);podcastControllers.delete(audio);return;
  }
  const at=position();if(Number.isFinite(at))watcher?.(at);
  if(!selection||audio.paused||audio.seeking||rewinding)return;
  if(selection.strict&&at<selection.start-.12){seek(selection.start);return}
  if(at>=selection.end){
   if(selection.repeat){rewinding=true;seek(selection.start);rewinding=false}
   else{audio.pause();if(!selection.strict)selection=null;signal()}
  }
 },60);
 podcastControllers.set(audio,controller);return controller;
}

function youtubeController(frame) {
 if(frame?.tagName==='AUDIO')return Promise.resolve(podcastController(frame));
 const existing = youtubeControllers.get(frame);
 if (existing) return existing;
 const controller = loadYouTubeAPI().then(YT => new Promise((resolve, reject) => {
  if (!frame.isConnected) {
   reject(Error('Trình phát đã đóng.'));
   return;
  }
  let selection = null;
  let nextRewind = 0;
  let player;
  let watcher = null;
  let stateWatcher = null;
  const timer = setTimeout(() => {
   player?.destroy();
   reject(Error('Trình phát YouTube chưa sẵn sàng.'));
  }, 12000);
  function playSelection() {
   player.loadVideoById({
    videoId: frame.dataset.videoId,
    startSeconds: selection.start,
    // Repeat uses the live playhead so rewinding does not reload the video.
    ...(selection.repeat || selection.liveBoundary ? {} : { endSeconds: selection.end }),
   });
  }
  player = new YT.Player(frame, {
   events: {
    onReady: () => {
     clearTimeout(timer);
     resolve({
      watch(listener) { watcher = listener; },
      watchState(listener) { stateWatcher = listener; },
      pause(keepRange = false) { if (!keepRange) selection = null; player.pauseVideo(); },
      cue(start, end, strict = false) {
       selection = strict ? { start, end, repeat: false, strict: true } : null;
       nextRewind = performance.now() + 500;
       player.cueVideoById({ videoId: frame.dataset.videoId, startSeconds: start, endSeconds: end });
      },
      setRate(rate) {
       const available = player.getAvailablePlaybackRates();
       if (Array.isArray(available) && !available.includes(rate)) return false;
       player.setPlaybackRate(rate);
       return true;
      },
      position() { return player.getCurrentTime(); },
      duration() { return player.getDuration(); },
      // Resume a Listening Lab sentence without affecting regular transcript controls.
      resume(start, end, strict = false) {
       selection = { start, end, repeat: false, strict };
       nextRewind = performance.now() + 500;
       const position = player.getCurrentTime();
       if (Number.isFinite(position) && start <= position && position < end - 0.1) player.playVideo();
       else playSelection();
      },
      play(start, end, repeat, strict = false) {
       selection = { start, end, repeat, strict, liveBoundary:true };
       nextRewind = performance.now() + 500;
       // Seek the loaded video instead of reloading the whole clip for each cue.
       player.seekTo(start, true);
       player.playVideo();
      },
      stopRepeat() { if (selection) selection.repeat = false; },
     });
     const tick = setInterval(() => {
      if (!frame.isConnected) {
       clearInterval(tick);
       player.destroy();
       return;
      }
      const position = player.getCurrentTime();
      if (Number.isFinite(position)) watcher?.(position);
      if (selection?.repeat && position >= selection.start && position < selection.end) {
       nextRewind = 0;
      }
      if ((selection?.strict || selection?.liveBoundary) && player.getPlayerState() === YT.PlayerState.PLAYING &&
          Number.isFinite(position) && position < selection.start - .2 && performance.now() >= nextRewind) {
       nextRewind = performance.now() + 500;
       player.seekTo(selection.start, true);
      }
      if (selection && player.getPlayerState() === YT.PlayerState.PLAYING &&
          position >= selection.end) {
       if (selection.repeat) {
        const now = performance.now();
        // The iframe may report the previous position until the seek completes.
        if (now >= nextRewind) {
         nextRewind = now + 500;
         player.seekTo(selection.start, true);
        }
       } else {
        // Keep the Listening Lab boundary locked when native YouTube Play is used.
        if (!selection.strict) selection = null;
        player.pauseVideo();
       }
      }
     }, 60);
    },
    onStateChange: event => {
     stateWatcher?.(event.data);
     if (event.data === YT.PlayerState.ENDED && selection?.repeat) playSelection();
    },
    onError: () => {
     selection = null;
     frame.dispatchEvent(new Event('spokey-player-error'));
     clearTimeout(timer);
     reject(Error('Video này không phát được trong trình phát nhúng.'));
    },
   },
  });
 })).catch(error => {
  youtubeControllers.delete(frame);
  throw error;
 });
 youtubeControllers.set(frame, controller);
 return controller;
}

function lessonTimestamp(seconds) {
 const whole = Math.floor(seconds);
 const pad = value => String(value).padStart(2, '0');
 return [pad(Math.floor(whole / 3600)), pad(Math.floor(whole / 60) % 60), pad(whole % 60)].join(':');
}

function lessonPlayback(host, data, {manualRange=true}={}) {
 const vi = lang === 'vi';
 const status = el('p', '', 'note');
 status.setAttribute('role', 'status');
 const frame = $('youtubePlayer');
 let controller;
 let active;
 function clear() {
  active?.setAttribute('aria-pressed', 'false');
  active = null;
 }
 function run(start, end, repeat, button) {
  if (!controller) {
   status.textContent = vi ? 'Đang kết nối trình phát…' : 'Connecting to the player…';
   return;
  }
  if (!Number.isFinite(start) || !(end > start)) return;
  if (repeat && active === button) {
   clear();
   controller.stopRepeat();
   return;
  }
  clear();
  if (repeat) {
   active = button;
   active.setAttribute('aria-pressed', 'true');
  }
  status.textContent = '';
  controller.play(start, end, repeat);
 }
 if (frame) {
  youtubeController(frame).then(connected => {
   if (!host.isConnected) return;
   controller = connected;
   controller.stopRepeat();
   status.textContent = '';
  }).catch(error => { status.textContent = error.message; });
 }
 const minimum = data.clip_start ?? data.segments?.[0]?.start;
 const maximum = data.clip_end ?? data.duration;
 const controls = el('details', null, 'quick-lesson-range');
 controls.append(el('summary', vi ? 'Chọn đoạn lặp theo mốc giờ' : 'Set a custom loop'));
 const fields = el('div', null, 'quick-lesson-actions');
 const inputs = [vi ? 'Bắt đầu' : 'Start', vi ? 'Kết thúc' : 'End'].map(name => {
  const label = el('label', name);
  const input = el('input');
  input.placeholder = '00:59:15';
  label.append(input);
  fields.append(label);
  return input;
 });
 function parse(value) {
  const parts = value.trim().match(/^(?:(\d+):)?([0-5]?\d):([0-5]\d(?:[.,]\d{1,3})?)$/);
  if (!parts) return NaN;
  return Number(parts[1] || 0) * 3600 + Number(parts[2]) * 60 + Number(parts[3].replace(',', '.'));
 }
 const loop = el('button', vi ? '↻ Lặp đoạn này' : '↻ Loop this range');
 loop.setAttribute('aria-pressed', 'false');
 loop.onclick = () => {
  const [start, end] = inputs.map(input => parse(input.value));
  if (!(start >= minimum && end <= maximum && end > start)) {
   status.textContent = vi
    ? 'Nhập hai mốc hợp lệ trong đoạn bài học, ví dụ 00:59:15 và 00:59:18.'
    : 'Enter two valid times within the lesson, for example 00:59:15 and 00:59:18.';
   return;
  }
  run(start, end, true, loop);
 };
 fields.append(loop);
 controls.append(fields);
 if (!frame) status.textContent = vi ? 'Mở video để nghe.' : 'Open the video to listen.';
 if(manualRange)host.append(controls);
 host.append(status);
 return {
  run,
  stopCardRepeat(card) {
   if(active&&card?.contains(active)){clear();controller?.stopRepeat();}
  },
  repeat(cue, button) {
   if (!manualRange || ((data.native_cue_timing || data.transcript_source==='gemini_audio' || data.media_source==='omny') && cue.end - cue.start <= 20)) run(cue.start, cue.end, true, button);
   else {
    controls.open = true;
    inputs[0].value = lessonTimestamp(cue.start);
    inputs[1].value = '';
    status.textContent = vi ? 'Phụ đề chưa có mốc đủ chi tiết. Nhập mốc bắt đầu và kết thúc muốn lặp.' : 'This caption has coarse timing. Set the exact start and end of your loop.';
    inputs[1].focus();
   }
  },
 };
}

function youtubeVocabularyCue(word, cues) {
 const timing=word?._speaky_vocab_timing;if(Number.isFinite(timing?.start)&&Number.isFinite(timing?.end)&&timing.end>timing.start)return {start:timing.start,end:timing.end};
 const normalize = text => String(text).normalize('NFKC').toLowerCase().replace(/[’‘]/g, "'").match(/[\p{L}\p{N}]+(?:['\-][\p{L}\p{N}]+)*/gu) || [];
 const target = normalize(word.phrase);
 if (!target.length) return;
 const ordered = (Array.isArray(cues)?cues:[]).filter(c=>typeof c?.text==='string'&&Number.isFinite(c.start)&&Number.isFinite(c.end)&&c.end>c.start).sort((a,b)=>a.start-b.start||a.end-b.end);
 const source=[];
 ordered.forEach((cue,index)=>{
  const clean=window.SpeakyListeningLab?.cleanCaption?.(cue.text)??cue.text;
  for(const token of normalize(clean))source.push({token,index});
 });
 for(let i=0;i+target.length<=source.length;i++){
  if(!target.every((token,j)=>token===source[i+j].token))continue;
  const first=source[i].index,last=source[i+target.length-1].index;
  const span=ordered.slice(first,last+1);
  return {start:span[0].start,end:Math.max(...span.map(c=>c.end)),text:span.map(c=>c.text).join(' ')};
 }
}

function youtubeVocabularyActions(word, cue, playback, fullLabel = false) {
 const vi = lang === 'vi';
 const actions = el('div', null, 'quick-lesson-actions');
 const podcast=$('youtubePlayer')?.tagName==='AUDIO';
 const listen = el('button', vi ? (fullLabel ? (podcast?'▶ Nghe trong audio':'▶ Nghe trong video') : '▶ Nghe') : (fullLabel ? (podcast?'▶ Listen in audio':'▶ Listen in video') : '▶ Listen'));
 const repeat = el('button', vi ? '↻ Lặp' : '↻ Loop');
 repeat.setAttribute('aria-pressed', 'false');
 listen.disabled = repeat.disabled = !cue || !$('youtubePlayer');
 if (listen.disabled) {
  listen.title = repeat.title = vi
   ? 'Chưa có mốc phụ đề để phát cụm này.'
   : 'No caption timestamp is available for this chunk.';
 }
 if (cue) {
  listen.onclick = () => playback.run(cue.start, cue.end, false);
  repeat.onclick = () => playback.repeat(cue, repeat);
 } else if(typeof speechSynthesis!=='undefined'&&typeof SpeechSynthesisUtterance!=='undefined'){listen.disabled=false;listen.title=vi?'Giọng đọc mẫu':'Sample pronunciation';listen.onclick=()=>{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(word.study_form||word.phrase);u.lang='en-AU';speechSynthesis.speak(u)}}
 const isSaved = saved.some(item => item.phrase.toLowerCase() === word.phrase.toLowerCase());
 const save = el('button', isSaved ? (vi ? '✓ Đã lưu' : '✓ Saved') : (vi ? '+ Lưu' : '+ Save'));
 const feedback = el('small');
 feedback.setAttribute('role','status');
 save.disabled = isSaved;
 save.onclick = async () => {
  save.disabled = true;
  feedback.textContent = '';
  try {
   const response = await speakyFetch('/api/vocabulary', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(word),
   });
   if (!response.ok) throw Error();
   save.textContent = vi ? '✓ Đã lưu' : '✓ Saved';
   await refreshBook();
  } catch {
   save.disabled = false;
   feedback.textContent = vi ? 'Chưa lưu được. Thử lại.' : 'Could not save. Try again.';
  }
 };
 actions.append(listen, repeat, save, feedback);
 return actions;
}

// Remember the active expression and reading mode while changing lesson tabs.
const youtubeVocabularyViewState=new WeakMap();
function youtubeVocabulary(host, data, words) {
 const vi = lang === 'vi';
 const groupHost=el('div',null,'youtube-vocab-topics');
 const topicGroups=new Map();
 const extraSection=el('details',null,'youtube-vocab-group youtube-vocab-extra');
 const extraSummary=el('summary',vi?'Cụm bổ sung':'Additional expressions');
 extraSection.append(extraSummary);
 const isExtra=word=>(word.topic_classification_version===2&&word.topic_priority==='extra')||([3,4].includes(word.visual_review?.version)&&word.visual_review?.priority==='extra');
 const viewState=youtubeVocabularyViewState.get(data)||{key:null,list:false,lane:'visual',keys:{},lists:{},laneChosen:false};
 youtubeVocabularyViewState.set(data,viewState);
 host.classList.add('youtube-vocab-navigator');
 let activeItem=null, matches=[], currentIndex=0;
 // A palette indexed by semantic group, independent of search and card type.
 // Colors are unique within a lesson; an extended palette handles more groups.
 const hues=[190,33,264,143,335,216,52,174,7,290,100,237];
 function paintTopic(section,index){
  const hue=index<hues.length?hues[index]:(index*137.508)%360;
  section.style.setProperty('--vocab-topic-ink','hsl('+hue+' 58% 29%)');
  section.style.setProperty('--vocab-topic-bg','hsl('+hue+' 62% 94%)');
  section.style.setProperty('--vocab-topic-border','hsl('+hue+' 52% 76%)');
 }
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
 }
 const empty = el('p', data.reviewed_lesson?(vi?'Từ vựng đang chờ duyệt.':'Vocabulary awaiting review.'):(vi ? 'Chưa có từ vựng.' : 'No vocabulary yet.'));
 empty.setAttribute('role', 'status');
 const tools=el('div',null,'youtube-vocab-tools');
 const expand=el('button',vi?'Bổ sung từ vựng (AI)':'Expand vocabulary (AI)');
 expand.type='button';
 expand.title=vi?'Phân tích lại phụ đề đã lưu, dùng một lượt AI.':'Analyse saved captions with one AI request.';
 const enrich=el('button',vi?'Bổ sung cách tư duy (AI)':'Add word insights (AI)');
 enrich.type='button';
 enrich.title=vi?'Dùng một lượt AI để bổ sung so sánh cách diễn đạt từ phụ đề đã lưu.':'Use one AI request to explain missing chunks from saved captions.';
 const updateStatus=el('small',null,'youtube-vocab-update-status');
 updateStatus.setAttribute('role','status');
 const navigation=el('nav',null,'youtube-vocab-navigation');
 navigation.setAttribute('aria-label',vi?'Điều hướng từ vựng':'Vocabulary navigation');
 const previous=el('button',vi?'‹ Trước':'‹ Previous','youtube-vocab-previous');
 const next=el('button',vi?'Tiếp theo ›':'Next ›','youtube-vocab-next');
 const counter=el('span',null,'youtube-vocab-counter');
 counter.setAttribute('role','status');counter.setAttribute('aria-live','polite');
 const mode=el('button',null,'youtube-vocab-view-mode');
 for(const button of [previous,next,mode])button.type='button';
 previous.setAttribute('aria-label',vi?'Cụm từ trước':'Previous expression');
 next.setAttribute('aria-label',vi?'Cụm từ tiếp theo':'Next expression');
 navigation.append(previous,counter,next,mode);
 tools.append(expand,enrich,updateStatus);
 const lanes=el('div',null,'youtube-vocab-lanes');
 lanes.setAttribute('role','group');lanes.setAttribute('aria-label',vi?'Chế độ học từ vựng':'Vocabulary study modes');
 const visualLane=el('button',null,'youtube-vocab-lane'),spokenLane=el('button',null,'youtube-vocab-lane');
 visualLane.type=spokenLane.type='button';lanes.append(visualLane,spokenLane);
 const content=el('div',null,'youtube-vocab-scroll');
 content.append(groupHost,empty);
 host.append(tools,lanes,content,navigation);
 const playback = lessonPlayback(content, data,{manualRange:false});
 const cues = data.segments || [];
 let items=[], updating=false;
 const adminUpgrade=window.SpeakyAuth?.role?.()==='admin'&&/^[a-f0-9]{32}$/.test(data.history_id||'');
 let upgradePolling=false, upgradeTimer=null;
 const hasText=v=>typeof v==='string'&&!!v.trim();
 const normalizePhrase=v=>String(v||'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const ordinary=(t,phrase)=>[t?.ordinary,t?.simple].find(x=>hasText(x)&&normalizePhrase(x)&&normalizePhrase(x)!==normalizePhrase(phrase));
 const validThinking=(t,phrase)=>t&&typeof t==='object'&&hasText(ordinary(t,phrase))&&hasText(t.difference);
 function thinkingPanel(word){
  const t=word.thinking;
  if(!validThinking(t,word.phrase))return null;
  const right=el('div',null,'youtube-vocab-thinking');
  const compare=el('section',null,'youtube-vocab-compare');

  function row(label,phrase,focus,source){
   const item=el('div',null,'youtube-vocab-compare-row'+(source?' is-source':''));
   item.append(el('small',label),el(source?'strong':'span',phrase));
   if(focus)item.append(el('p',focus,'youtube-vocab-compare-focus'));
   return item;
  }
  const columns=el('div',null,'youtube-vocab-compare-columns');
  columns.append(row(vi?'Cách suy nghĩ thông thường':'Common learner wording',ordinary(t,word.phrase),t.ordinary_focus||t.simple_focus||'',false),
   row(vi?'Cách nói trong video':'Source wording',word.phrase,t.source_focus||'',true));
  compare.append(columns);
  const contrast=el('div',null,'youtube-vocab-contrast');
  const difference=el('p',null,'youtube-vocab-difference');
  difference.append(el('strong',vi?'Khác biệt: ':'Difference: '),document.createTextNode(t.difference));
  contrast.append(difference);
  if(Array.isArray(t.word_choices)){
   const specific=el('p',null,'youtube-vocab-word-choices');
   let count=0;
   for(const choice of t.word_choices.slice(0,3)){
    if(!choice||!hasText(choice.term)||!hasText(choice.reason)||!(' '+normalizePhrase(word.phrase)+' ').includes(' '+normalizePhrase(choice.term)+' '))continue;
    if(count++)specific.append(document.createTextNode(' · '));
    specific.append(el('strong',choice.term+': '),document.createTextNode(choice.reason));
   }
   if(count)contrast.append(specific);
  }
  compare.append(contrast);
  right.append(compare);return right;
 }
 function draw(){
  if(activeItem)playback.stopCardRepeat(activeItem.card);
  activeItem=null;
  groupHost.replaceChildren();topicGroups.clear();extraSection.replaceChildren(extraSummary);
  const seen=new Set();
  const availablePhrases=new Set(words.map(w=>w.phrase));
  const visible=window.SpeakyVisualWordBuilding?.visibleWords?.(words)??words.filter(word=>{
   const review=word.visual_review;
   if(review?.version===4&&review.duplicate_of&&review.duplicate_of!==word.phrase&&availablePhrases.has(review.duplicate_of))return false;
   const key=JSON.stringify([String(word.phrase||'').trim().toLowerCase(),String(word.meaning||'').trim().toLowerCase()]);
   if(seen.has(key))return false;seen.add(key);return true;
  });
  items=visible.map((word,index)=>{
   const cue = youtubeVocabularyCue(word, cues);
   const card = el('article', null, 'youtube-vocab-card');
   const left=el('div',null,'youtube-vocab-main');
   const top=el('div',null,'youtube-vocab-top');
   const category=word.topic_classification_version===2?word.topic_category||word.category:word.category;
   if(category)top.append(el('small',category,'youtube-vocab-category'));
   top.append(youtubeVocabularyActions(word,cue,playback,false));
   left.append(top,el('h4', word.phrase));
   if (word.meaning) left.append(el('p', word.meaning));
   const studyForm=word.visual_review?.version===4&&word.visual_review.study_form||word.study_form;
   if(typeof studyForm==='string'&&studyForm.trim()&&studyForm.trim().toLowerCase()!==word.phrase.trim().toLowerCase()){
    const form=el('p',null,'youtube-vocab-study-form');
    form.append(el('strong',vi?'Mẫu dùng: ':'Study form: '),document.createTextNode(studyForm));
    left.append(form);
   }
   const source=word.chunk_source_v52;
   if(source&&typeof source.phrase==='string'&&source.phrase!==word.phrase){
    const original=el('details',null,'youtube-vocab-original');
    original.append(el('summary',vi?'Cụm gốc trong video':'Original phrase in video'),el('p',source.phrase));
    if(source.meaning)original.append(el('p',source.meaning));
    left.append(original);
   }
   card.append(left);
   const visual=window.SpeakyVisualWordBuilding?.mount(word,left,card,lang);
   const thinking=thinkingPanel(word);
   if(thinking)card.classList.add('has-thinking');
   const body=visual?el('div',null,'youtube-vocab-media-content'):card;
   if(visual){body.append(visual);card.append(body);}
   if(thinking)body.append(thinking);
   if(!thinking){
    const missing=el('div',null,'youtube-vocab-missing-thinking');
    missing.append(el('small',vi?'Phần so sánh đang chờ bổ sung.':'Wording comparison pending.'));
    body.append(missing);
   }
   const group=isExtra(word)?extraSection:topicGroup(word);
   group.append(card);
   return {card,group,visual:!!visual,key:JSON.stringify([word.phrase,word.meaning||''])};
  });
  const ordered=[...topicGroups.values()].sort((a,b)=>Number(a.dataset.topicRank)-Number(b.dataset.topicRank));
  ordered.forEach((section,index)=>{paintTopic(section,index);groupHost.append(section);});
  paintTopic(extraSection,ordered.length);
  groupHost.append(extraSection);
  // Navigate in the same category order used for the visible list.
  const ranks=new Map([...ordered,extraSection].map((group,index)=>[group,index]));
  items.sort((a,b)=>ranks.get(a.group)-ranks.get(b.group));
  expand.hidden=adminUpgrade||!data.history_id||data.vocabulary_expanded||words.length>=8;
  enrich.hidden=adminUpgrade||!data.history_id||!words.some(w=>!validThinking(w.thinking,w.phrase)&&youtubeVocabularyCue(w,cues));
  filter();
 }
 function showSelection(resetScroll=false){
  const selected=matches[currentIndex]||null;
  if(activeItem&&activeItem!==selected)playback.stopCardRepeat(activeItem.card);
  activeItem=selected;
  if(selected){viewState.key=selected.key;viewState.keys[viewState.lane]=selected.key;}
  const listed=viewState.list;
  host.classList.toggle('youtube-vocab-list-mode',listed);
  const matching=new Set(matches);
  for(const item of items)item.card.hidden=listed?!matching.has(item):item!==selected;
  for(const group of topicGroups.values())group.hidden=!items.some(item=>item.group===group&&!item.card.hidden);
  const extraCount=matches.filter(item=>item.group===extraSection).length;
  extraSection.hidden=listed?!extraCount:selected?.group!==extraSection;
  extraSummary.textContent=(vi?'Cụm bổ sung':'Additional expressions')+' ('+extraCount+')';
  if(!listed)extraSection.open=selected?.group===extraSection;
  empty.hidden=matches.length>0;
  previous.hidden=next.hidden=listed;
  previous.disabled=!selected||currentIndex===0;
  next.disabled=!selected||currentIndex===matches.length-1;
  counter.textContent=listed?(matches.length+(vi?' cụm':' expressions')):((selected?currentIndex+1:0)+' / '+matches.length);
  mode.textContent=listed?(vi?'Từng cụm':'One at a time'):(vi?'Danh sách':'List');
  mode.setAttribute('aria-pressed',String(listed));
  if(resetScroll)content.scrollTop=0;
 }
 function filter(){
  const counts={visual:items.filter(item=>item.visual).length,spoken:items.filter(item=>!item.visual).length};
  if(!viewState.laneChosen&&!counts[viewState.lane])viewState.lane=counts.visual?'visual':counts.spoken?'spoken':viewState.lane;
  visualLane.textContent=(vi?'Từ vựng hình ảnh':'Visual Vocabulary')+' · '+counts.visual;
  spokenLane.textContent=(vi?'Cách diễn đạt':'Spoken English')+' · '+counts.spoken;
  for(const [button,lane] of [[visualLane,'visual'],[spokenLane,'spoken']]){
   button.setAttribute('aria-pressed',String(viewState.lane===lane));
   button.classList.toggle('active',viewState.lane===lane);
  }
  matches=items.filter(item=>item.visual===(viewState.lane==='visual'));
  empty.textContent=data.shared_learning&&!words.length?(vi?'Bài học chưa có từ vựng.':'No vocabulary in this lesson.'):vi?(viewState.lane==='visual'?'Chưa có cụm từ kèm hình ảnh.':'Chưa có cụm từ không kèm hình ảnh.'):(viewState.lane==='visual'?'No illustrated vocabulary yet.':'No text-only expressions yet.');
  const kept=matches.findIndex(item=>item.key===viewState.keys[viewState.lane]);
  currentIndex=kept>=0?kept:Math.min(currentIndex,Math.max(0,matches.length-1));
  showSelection();
 }
 function move(delta){
  if(viewState.list||!matches.length)return;
  const index=currentIndex+delta;
  if(index<0||index>=matches.length)return;
  currentIndex=index;showSelection(true);
 }
 function selectLane(lane){
  if(lane===viewState.lane)return;
  viewState.lists[viewState.lane]=viewState.list;
  viewState.lane=lane;viewState.laneChosen=true;viewState.list=!!viewState.lists[lane];
  currentIndex=0;filter();content.scrollTop=0;
 }
 visualLane.onclick=()=>selectLane('visual');
 spokenLane.onclick=()=>selectLane('spoken');
 previous.onclick=()=>move(-1);
 next.onclick=()=>move(1);
 mode.onclick=()=>{
  viewState.list=!viewState.list;viewState.lists[viewState.lane]=viewState.list;
  if(viewState.list)extraSection.open=false;
  showSelection(true);
 };
 expand.onclick=async()=>{
  if(updating||expand.disabled||!data.history_id||data.vocabulary_expanded)return;
  updating=true;expand.disabled=enrich.disabled=true;updateStatus.textContent=vi?'Đang bổ sung từ phụ đề đã lưu…':'Analysing saved captions…';
  const previous=words.length;
  try{
   const res=await speakyFetch('/api/history/'+encodeURIComponent(data.history_id)+'/youtube-vocabulary?lang='+(vi?'vi':'en'),{method:'POST'});
   const result=await res.json();
   if(!res.ok||!Array.isArray(result.vocabulary))throw Error(typeof result.detail==='string'?result.detail:'Vocabulary update failed.');
   const updated=result.vocabulary.filter(x=>x&&typeof x.phrase==='string');
   if(!updated.length)throw Error('No vocabulary returned.');
   words.splice(0,words.length,...updated);
   data.analysis=data.analysis||{};data.analysis.vocabulary=updated;data.vocabulary_expanded=true;
   if(host.isConnected){
    draw();
    updateStatus.textContent=updated.length>previous?(vi?'Đã bổ sung, tổng cộng ':'Updated: ')+updated.length+(vi?' mục học.':' items.'):(vi?'Chưa tìm thêm được mục phù hợp.':'No additional suitable items were found.');
   }
  }catch(e){
   updateStatus.textContent=vi?'Chưa bổ sung được. '+(e.message||'Hãy thử lại.'):'Could not expand vocabulary. '+(e.message||'Try again.');
  }finally{updating=false;expand.disabled=enrich.disabled=false;}
 };
 async function refreshUpgrade(){
  if(!adminUpgrade||!host.isConnected||upgradePolling)return;
  upgradePolling=true;upgradeTimer=null;
  try{
   const res=await speakyFetch('/api/admin/lesson-upgrade/lesson/'+encodeURIComponent(data.history_id));
   const result=await res.json();
   if(!res.ok)throw Error(result.detail||'Upgrade status unavailable.');
   if(!host.isConnected)return;
   if(result.lesson_version){data.lesson_version=result.lesson_version;window.SpeakyLessonVersion?.render($('lessonVersionMeta'),data.lesson_version,vi?'vi':'en');}
   let changed=false;
   if(Array.isArray(result.vocabulary)){
    const updated=result.vocabulary.filter(w=>w&&typeof w.phrase==='string');
    changed=JSON.stringify(words)!==JSON.stringify(updated);
    if(changed){words.splice(0,words.length,...updated);data.analysis=data.analysis||{};data.analysis.vocabulary=updated;}
   }
   if(changed)draw();
   const running=result.job?.status==='running';
   enrich.disabled=expand.disabled=running||updating;
   if(running){
    updateStatus.textContent=vi?'Đang có tiến trình nâng cấp · '+result.pending+' cụm chờ bổ sung…':'Upgrade running · '+result.pending+' comparisons pending…';
    upgradeTimer=setTimeout(refreshUpgrade,2000);
   }else{
    const error=result.job?.errors?.find(x=>x.id===data.history_id);
    updateStatus.textContent=result.topics_pending?(error?error.detail:(vi?'Cần kiểm tra lại phân loại theo ngữ cảnh. Dùng Nâng cấp bài học.':'Use Upgrade lesson to group '+result.topics_pending+' items.')):result.pending?(error?error.detail:(vi?'Còn '+result.pending+' cụm cần bổ sung.':' '+result.pending+' comparisons still pending.')):(result.blocked?(vi?'Có '+result.blocked+' cụm chưa đối chiếu được với phụ đề đã lưu.':' '+result.blocked+' chunks could not be matched to saved captions.'):(changed||updating?(vi?'Đã cập nhật so sánh từ vựng.':'Vocabulary comparisons updated.') : ''));
   }
  }catch(e){if(host.isConnected)updateStatus.textContent=(vi?'Chưa kiểm tra được nâng cấp. ':'Could not check upgrade. ')+e.message;}
  finally{upgradePolling=false;if(!upgradeTimer&&!updating){enrich.disabled=expand.disabled=false;}}
 }
 async function startVocabularyUpgrade(){
  if(updating||enrich.disabled)return;
  clearTimeout(upgradeTimer);
  updating=true;enrich.disabled=expand.disabled=true;
  updateStatus.textContent=vi?'Đang bắt đầu nâng cấp…':'Starting upgrade…';
  try{
   const response=await speakyFetch('/api/admin/lesson-upgrade',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids:[data.history_id],lang:vi?'vi':'en'})});
   const result=await response.json();
   if(!response.ok&&response.status!==409)throw Error(result.detail||'Upgrade failed.');
  }catch(e){updateStatus.textContent=e.message;}
  finally{updating=false;enrich.disabled=expand.disabled=false;await refreshUpgrade();}
 }
 async function fillThinking(auto=false){
  if(updating||enrich.disabled||enrich.hidden||!data.history_id)return;
  if(adminUpgrade&&!auto){await startVocabularyUpgrade();return;}
  if(auto)data.vocabulary_thinking_auto_attempted=true;
  updating=true;expand.disabled=enrich.disabled=true;
  updateStatus.textContent=vi?'Đang hoàn thiện so sánh từ phụ đề đã lưu…':'Completing comparisons from saved captions…';
  try{
   const res=await speakyFetch('/api/history/'+encodeURIComponent(data.history_id)+'/youtube-vocabulary-thinking?lang='+(vi?'vi':'en')+(auto?'&auto=true':''),{method:'POST'});
   const result=await res.json();
   if(!res.ok||!Array.isArray(result.vocabulary))throw Error(typeof result.detail==='string'?result.detail:'Vocabulary insights failed.');
   const updated=result.vocabulary.filter(x=>x&&typeof x.phrase==='string');
   words.splice(0,words.length,...updated);
   data.analysis=data.analysis||{};data.analysis.vocabulary=updated;
   if(host.isConnected){
    draw();
    updateStatus.textContent=enrich.hidden?'':(vi?'Một số cụm chưa được AI hoàn thiện. Bạn có thể thử lại.':'Some comparisons are still incomplete. You can retry.');
   }
  }catch(e){
   updateStatus.textContent=vi?'Chưa bổ sung được. '+(e.message||'Hãy thử lại.'):'Could not add insights. '+(e.message||'Try again.');
  }finally{updating=false;expand.disabled=enrich.disabled=false;}
 }
 enrich.onclick=()=>fillThinking(false);
 draw();
 // Read persisted comparisons and watch an already-running job, without AI.
 if(adminUpgrade){enrich.disabled=true;refreshUpgrade();}
 return ()=>{if(host.isConnected)draw();};
}

// Cache each selected answer independently; switching questions never reuses another answer's image.
const answerInfographicJobs = new WeakMap();
function answerInfographicControl(data, pairIndex, region, view='answer'){
 const vi=lang==='vi';
 const cacheIndex=view+':'+pairIndex;
 const button=el('button','✦ Infographic','answer-infographic-button');
 button.type='button';button.disabled=!data.history_id;button.setAttribute('aria-expanded','false');
 button.title=vi?'Vẽ infographic từ đoạn này (AI)':'Create an infographic from this passage (AI)';
 region.hidden=true;
 const status=el('p',null,'answer-infographic-status');status.setAttribute('role','status');
 region.append(status);
 let rendered=false,pending=false;
 function outlineView(outline){
  const paper=el('article',null,'answer-infographic-outline');
  paper.lang='en';paper.append(el('h3',outline.topic));
  for(const group of outline.groups){
   const part=el('section',null,'answer-infographic-group');
   part.append(el('h4',group.heading));
   const paragraph=el('p',null,'answer-infographic-paragraph');
   const body=typeof group.paragraph==='string' ? group.paragraph : group.phrases.join(' · ');
   const norm=value=>value.toLowerCase().replace(/[’‘]/g,"'");
   const text=norm(body);
   const spans=[];
   for(const phrase of group.phrases){
    const needle=norm(phrase);
    if(!needle)continue;
    let start=text.indexOf(needle);
    while(start!==-1){
     const end=start+needle.length;
     const word=char=>!!char&&/[a-z0-9]/i.test(char);
     if(!word(text[start-1])&&!word(text[end]))spans.push([start,end]);
     start=text.indexOf(needle,end);
    }
   }
   spans.sort((a,b)=>a[0]-b[0]||b[1]-a[1]);
   let cursor=0;
   for(const [start,end] of spans){
    if(start<cursor)continue;
    paragraph.append(document.createTextNode(body.slice(cursor,start)));
    const strong=el('strong');strong.append(el('em',body.slice(start,end)));paragraph.append(strong);
    cursor=end;
   }
   paragraph.append(document.createTextNode(body.slice(cursor)));
   part.append(paragraph);paper.append(part);
  }
  return paper;
 }
 async function load(){
  if(pending||rendered)return;
  pending=true;button.disabled=true;
  status.textContent=vi?'Đang chọn cụm từ và vẽ infographic…':'Selecting key phrases and drawing your infographic…';
  region.replaceChildren(status);
  let jobs=answerInfographicJobs.get(data);
  if(!jobs){jobs=new Map();answerInfographicJobs.set(data,jobs);}
  let job=jobs.get(cacheIndex);
  if(!job){
   job=(async()=>{
    const response=await speakyFetch('/api/history/'+encodeURIComponent(data.history_id)+'/answer-infographic?index='+pairIndex+'&view='+view,{method:'POST'});
    const result=await response.json().catch(()=>({}));
    if(!response.ok||!result.outline||!Array.isArray(result.outline.groups))throw Error(typeof result.detail==='string'?result.detail:'Infographic request failed.');
    return result;
   })().catch(error=>{jobs.delete(cacheIndex);throw error;});
   jobs.set(cacheIndex,job);
  }
  try{
   const result=await job;
   if(!result.url)jobs.delete(cacheIndex);
   if(!region.isConnected)return;
   const exact=outlineView(result.outline);
   if(result.url){
    const img=el('img',null,'answer-infographic-image');img.alt=result.outline.topic;img.src=result.url;
    try{
     await img.decode();
     if(!region.isConnected)return;
     const details=el('details',null,'answer-infographic-exact');
     details.append(el('summary',vi?'Xem nội dung và cụm từ':'Read the learning text'),exact);
     const view=el('a',vi?'Mở ảnh lớn':'Open full-size infographic');view.href=result.url;view.target='_blank';view.rel='noopener';
     region.replaceChildren(img,view,details);rendered=true;return;
    }catch{jobs.delete(cacheIndex);}
   }
   if(!region.isConnected)return;
   status.textContent=vi?'Chưa vẽ được ảnh. Các cụm từ gốc đã sẵn sàng.':'Image unavailable. Your source phrases are ready.';
   const retry=el('button',vi?'Thử vẽ lại':'Retry illustration','answer-infographic-button');retry.type='button';retry.onclick=load;
   region.replaceChildren(status,exact,retry);
  }catch(error){
   if(region.isConnected){
    status.textContent=(vi?'Chưa tạo được infographic: ':'Could not create infographic: ')+error.message;
    const retry=el('button',vi?'Thử lại':'Retry','answer-infographic-button');retry.type='button';retry.onclick=load;
    region.replaceChildren(status,retry);
   }
  }finally{pending=false;button.disabled=!data.history_id;}
 }
 button.onclick=()=>{
  region.hidden=!region.hidden;
  button.setAttribute('aria-expanded',String(!region.hidden));
  if(!region.hidden){load();region.scrollIntoView?.({block:'nearest',behavior:'smooth'});}
 };
 return button;
}

function youtubeExpressionCoach(host,data){
 const vi=lang==='vi',t=(v,e)=>vi?v:e;
 const area=el('div',null,'answer-coach-content expression-coach');
 const status=el('p',null,'answer-coach-status');status.setAttribute('role','status');
 host.append(area,status);
 let index=0,loading=false;
 function playButton(range){
  const frame=$('youtubePlayer');
  if(!frame||!range||!Number.isFinite(range.start)||!Number.isFinite(range.end)||range.end<=range.start)return null;
  const b=el('button',t('▶ Nghe','▶ Listen'),'answer-coach-listen');b.type='button';
  b.onclick=async()=>{b.disabled=true;try{const c=await youtubeController(frame);if(host.isConnected)c.play(range.start,range.end,false)}catch(e){status.textContent=e.message}finally{b.disabled=false}};
  return b;
 }
 function draw(){
  area.replaceChildren();
  const passages=data.analysis?.expression_coaching;
  if(!Array.isArray(passages)){
   const intro=el('article',null,'answer-coach-empty');
   intro.append(el('h3',t('Học cách diễn đạt','Learn to express ideas')),el('p',t('Khám phá cách người nói triển khai ý, chọn cụm từ, sử dụng hình ảnh và liên kết lập luận từ phụ đề đã lưu.','Explore how the speaker develops ideas, chooses phrases, uses imagery and connects their reasoning in the saved captions.')));
   const go=el('button',t('Phân tích cách diễn đạt (AI)','Analyse expression (AI)'),'primary');
   go.disabled=loading||!data.history_id;go.type='button';
   go.onclick=async()=>{
    if(go.disabled||loading)return;loading=true;go.disabled=true;status.textContent=t('Đang phân tích…','Analysing…');
    try{
     const r=await speakyFetch('/api/history/'+encodeURIComponent(data.history_id)+'/youtube-expression-coach?lang='+(vi?'vi':'en'),{method:'POST'});
     const d=await r.json();
     if(!r.ok||!Array.isArray(d.expression_coaching))throw Error(typeof d.detail==='string'?d.detail:'Analysis failed.');
     data.analysis=data.analysis||{};data.analysis.expression_coaching=d.expression_coaching;
     if(host.isConnected){index=0;draw();status.textContent='';}
    }catch(e){status.textContent=e.message}finally{loading=false;go.disabled=false}
   };
   intro.append(go);area.append(intro);
  }else{
   const valid=passages.filter(p=>p&&p.title&&p.quote&&Array.isArray(p.steps)&&p.steps.length);
   if(!valid.length){
    const empty=el('article',null,'answer-coach-empty');
    empty.append(el('h3',t('Chưa có đoạn diễn đạt phù hợp','No suitable expression passage')),el('p',t('Không đủ lời nói rõ ràng trong phụ đề đã lưu để phân tích đáng tin cậy.','The saved captions do not contain enough clear speech for reliable analysis.')));area.append(empty);
   }else{
    index=Math.min(index,valid.length-1);const p=valid[index];
    const nav=el('div',null,'answer-coach-nav');
    const back=el('button',t('‹ Trước','‹ Previous')),next=el('button',t('Tiếp theo ›','Next ›'));
    back.disabled=index===0;next.disabled=index===valid.length-1;
    back.onclick=()=>{if(index>0){index--;draw()}};next.onclick=()=>{if(index<valid.length-1){index++;draw()}};
    nav.append(back,el('strong',t('Đoạn ','Passage ')+(index+1)+' / '+valid.length),next);area.append(nav);
    const region=el('section',null,'answer-infographic-region'),bar=el('div',null,'answer-infographic-bar');
    bar.append(answerInfographicControl(data,passages.indexOf(p),region,'expression'));area.append(bar,region);
    const original=el('article',null,'answer-coach-answer');
    const head=el('div',null,'answer-coach-section-head');
    head.append(el('h3',p.title));const play=playButton(p.range);if(play)head.append(play);
    original.append(head,el('small',t('Lời gốc','Original wording'),'answer-coach-timing'),el('p',transcriptReadableText(p.quote,vi),'answer-coach-quote'));
    area.append(original);
    const detail=el('section',null,'answer-coach-detail');
    detail.append(el('h3',t('Cách phát triển và liên kết ý','How the ideas develop')));
    const flow=el('div',null,'answer-coach-flow');
    p.steps.forEach((step,i)=>{if(i)flow.append(el('span','→','answer-coach-arrow'));flow.append(el('span',step.role,'answer-coach-role'))});detail.append(flow);
    const steps=el('ol',null,'answer-coach-steps');
    for(const step of p.steps){
     const li=el('li',null,'answer-coach-step'),head=el('div',null,'answer-coach-section-head');
     head.append(el('h4',step.role));const listen=playButton(step.range);if(listen)head.append(listen);
     li.append(head,el('blockquote',transcriptReadableText(step.quote,vi),'answer-coach-step-quote'),el('p',step.explanation,'answer-coach-explanation'));
     if(Array.isArray(step.phrases)&&step.phrases.length){
      const list=el('div',null,'expression-phrases');
      for(const phrase of step.phrases){
       const card=el('div',null,'expression-phrase');
       card.append(el('strong',phrase.phrase),el('p',phrase.effect),el('small',t('Ví dụ mới','New example')),el('p',phrase.example,'expression-example'));list.append(card);
      }
      li.append(list);
     }
     if(step.imagery){const image=el('div',null,'expression-imagery');image.append(el('strong',t('Hình ảnh và liên tưởng','Imagery and associations')),el('p',step.imagery));li.append(image)}
     if(step.frame){const model=el('div',null,'answer-coach-frame');model.append(el('small',t('Mẫu diễn đạt có thể tái sử dụng','Reusable expression pattern')),el('strong',step.frame));li.append(model)}
     steps.append(li);
    }
    detail.append(steps);area.append(detail);
    const transfer=el('section',null,'answer-coach-transfer');transfer.append(el('h3',t('Áp dụng vào tình huống khác','Apply it in another situation')),el('p',p.transfer));area.append(transfer);
   }
  }
  // Keep previous question-and-answer learning and its images available on demand.
  const extra=el('details',null,'answer-coach-empty expression-legacy');
  extra.append(el('summary',t('Phân tích hỏi – đáp (bổ sung)','Question & answer analysis (optional)')));
  const legacy=el('div');extra.append(legacy);let mounted=false;
  extra.ontoggle=()=>{if(extra.open&&!mounted){mounted=true;youtubeAnswerCoach(legacy,data)}};
  area.append(extra);
 }
 draw();
}

function youtubeAnswerCoach(host,data){
 const vi=lang==='vi';
 const frame=$('youtubePlayer');
 const area=el('div',null,'answer-coach-content');
 const status=el('p',null,'answer-coach-status');
 status.setAttribute('role','status');
 host.append(area,status);
 let index=0,loading=false;
 const text=v=>typeof v==='string'?v:'';
 async function listen(range,button){
  if(!frame||!range||!Number.isFinite(range.start)||!(range.end>range.start))return;
  button.disabled=true;
  try{
   const controller=await youtubeController(frame);
   if(!host.isConnected)return;
   controller.play(range.start,range.end,false);
   status.textContent='';
  }catch(e){status.textContent=e.message||'Playback failed.';}
  finally{button.disabled=false;}
 }
 function audioButton(label,range){
  if(!frame||!range||!Number.isFinite(range.start)||!(range.end>range.start))return null;
  const b=el('button',label,'answer-coach-listen');
  b.type='button';b.onclick=()=>listen(range,b);return b;
 }
 function draw(){
  area.replaceChildren();
  const pairs=data.analysis?.answer_coaching;
  if(!Array.isArray(pairs)){
   const intro=el('article',null,'answer-coach-empty');
   intro.append(el('h3',vi?'Học cách phát triển câu trả lời':'Learn how to develop an answer'),
    el('p',vi?'Phân tích cách người nói trả lời câu hỏi, đưa lý do, dẫn chứng và quan điểm dựa trên phụ đề đã lưu.':'Analyse the reasoning moves in real questions and responses from your saved captions.'));
   const go=el('button',vi?'Phân tích câu hỏi & trả lời (AI)':'Analyse questions and answers (AI)','primary');
   go.type='button';go.disabled=loading||!data.history_id;
   go.title=vi?'Dùng một lượt AI, không tạo lại phụ đề.':'One AI request; no retranscription.';
   go.onclick=async()=>{
    if(loading||go.disabled)return;
    loading=true;go.disabled=true;status.textContent=vi?'Đang tìm và phân tích các cặp câu hỏi – trả lời…':'Finding and analysing question-answer exchanges…';
    try{
     const r=await speakyFetch('/api/history/'+encodeURIComponent(data.history_id)+'/youtube-answer-coach?lang='+(vi?'vi':'en'),{method:'POST'});
     const result=await r.json();
     if(!r.ok||!Array.isArray(result.answer_coaching))throw Error(typeof result.detail==='string'?result.detail:'Answer analysis failed.');
     data.analysis=data.analysis||{};data.analysis.answer_coaching=result.answer_coaching;
     if(host.isConnected){index=0;draw();status.textContent='';}
    }catch(e){status.textContent=(vi?'Chưa phân tích được. ':'Could not analyse. ')+(e.message||'');}
    finally{loading=false;go.disabled=false;}
   };
   intro.append(go);
   if(!data.history_id)intro.append(el('p',vi?'Hãy lưu bài học trước khi phân tích.':'Save your lesson before analysing.','note'));
   area.append(intro);return;
  }
  const valid=pairs.filter(p=>p&&text(p.question)&&text(p.answer)&&Array.isArray(p.steps)&&p.steps.length);
  if(!valid.length){
   const empty=el('div',null,'answer-coach-empty');
   empty.append(el('h3',vi?'Không tìm thấy cặp hỏi – đáp phù hợp':'No complete question-answer exchange found'),
    el('p',vi?'Đoạn này có thể là độc thoại hoặc câu trả lời nằm ngoài đoạn đã chọn. Hãy thử một đoạn hội thoại hoặc phỏng vấn khác.':'This clip may be a monologue or the response may be outside your selection. Try an interview or conversation.'));area.append(empty);return;
  }
  index=Math.min(Math.max(index,0),valid.length-1);
  const current=valid[index];
  const nav=el('div',null,'answer-coach-nav');
  const back=el('button',vi?'‹ Trước':'‹ Previous'),next=el('button',vi?'Tiếp theo ›':'Next ›');
  back.disabled=index===0;next.disabled=index===valid.length-1;
  back.onclick=()=>{if(index>0){index--;draw();}};
  next.onclick=()=>{if(index<valid.length-1){index++;draw();}};
  const count=el('strong',(vi?'Câu hỏi ':'Question ')+(index+1)+' / '+valid.length);
  count.setAttribute('aria-live','polite');
  nav.append(back,count,next);area.append(nav);
  const infographicRegion=el('section',null,'answer-infographic-region');
  const infographicBar=el('div',null,'answer-infographic-bar');
  const infographicButton=answerInfographicControl(data,pairs.indexOf(current),infographicRegion);
  infographicBar.append(infographicButton);area.append(infographicBar,infographicRegion);
  const grid=el('div',null,'answer-coach-grid');
  const left=el('section',null,'answer-coach-original');
  const q=el('article',null,'answer-coach-question');
  const qHead=el('div',null,'answer-coach-section-head');
  qHead.append(el('h3',vi?'Câu hỏi gốc':'Original question'));
  const playQ=audioButton(vi?'▶ Nghe':'▶ Listen',current.question_range);if(playQ)qHead.append(playQ);
  q.append(qHead,el('p',current.question,'answer-coach-quote'));
  if(current.intent){
   const intent=el('p',null,'answer-coach-intent');
   intent.append(el('strong',vi?'Họ đang hỏi gì? ':'What is being asked? '),document.createTextNode(text(current.intent)));q.append(intent);
  }
  const a=el('article',null,'answer-coach-answer');
  const aHead=el('div',null,'answer-coach-section-head');
  aHead.append(el('h3',vi?'Câu trả lời gốc':'Original answer'));
  const playA=audioButton(vi?'▶ Nghe':'▶ Listen',current.answer_range);if(playA)aHead.append(playA);
  a.append(aHead,el('p',current.answer,'answer-coach-quote'));left.append(q,a);
  if(playQ||playA)left.append(el('small',vi?'Mốc nghe ước lượng theo phụ đề.':'Playback timing is estimated from captions.','answer-coach-timing'));
  const detail=el('section',null,'answer-coach-detail');
  detail.append(el('h3',vi?'Cách người nói phát triển ý':'How the speaker develops ideas'));
  const steps=el('ol',null,'answer-coach-steps');
  const roles=[];
  for(const step of current.steps){
   if(!step||!text(step.role)||!text(step.quote)||!text(step.explanation))continue;
   roles.push(step.role);
   const li=el('li',null,'answer-coach-step');
   li.append(el('h4',step.role),el('blockquote',step.quote,'answer-coach-step-quote'),el('p',step.explanation,'answer-coach-explanation'));
   if(text(step.frame)){
    const model=el('div',null,'answer-coach-frame');
    model.append(el('small',vi?'Mẫu áp dụng':'Reusable starter'),el('strong',step.frame));li.append(model);
   }
   steps.append(li);
  }
  detail.append(steps);grid.append(left,detail);area.append(grid);
  const takeaway=el('section',null,'answer-coach-transfer');
  takeaway.append(el('h3',vi?'Mẫu tư duy có thể tái sử dụng':'Reusable thinking pattern'));
  const flow=el('div',null,'answer-coach-flow');
  roles.forEach((role,i)=>{if(i){const arrow=el('span','→','answer-coach-arrow');arrow.setAttribute('aria-hidden','true');flow.append(arrow);}flow.append(el('span',role,'answer-coach-role'));});
  takeaway.append(flow);
  if(current.transfer)takeaway.append(el('p',text(current.transfer)));
  area.append(takeaway);
 }
 draw();
}

function youtubeQuickLesson(host, data, words) {
 const vi = lang === 'vi';
 const a = data.analysis || {};
 const content = a.quick_lesson || {};
 const cues = data.segments || [];
 const playback = lessonPlayback(host, data);
 const overview = el('section', null, 'quick-lesson-block');
 overview.append(el('h3', vi ? 'Hiểu trong 10 giây' : 'Understand in 10 seconds'));
 if (typeof content.summary === 'string' && content.summary.trim()) overview.append(el('p', content.summary));
 else overview.append(el('p', a.overview?.summary || a.overview?.takeaway || '—'));
 const flow = el('div', null, 'quick-lesson-flow');
 for (const step of Array.isArray(content.steps) ? content.steps : []) {
  const cue = cues.find(item => item.id === step?.segment_id);
  if (!cue) continue;
  const card = el('button', null, 'quick-lesson-step');
  card.append(el('small', '▶ ' + lessonTimestamp(cue.start)), el('strong', step.title), el('span', step.detail));
  card.onclick = () => playback.run(cue.start, data.clip_end ?? data.duration, false);
  flow.append(card);
 }
 if (flow.children.length) overview.append(flow);
 host.prepend(overview);

 const vocab = el('section', null, 'quick-lesson-block');
 const featured = words.slice(0, 3);
 vocab.append(el('h3', vi ? 'Cụm đáng học' : 'Chunks worth learning'));
 let practice;
 for (const word of featured) {
  const cue = youtubeVocabularyCue(word, cues);
  const row = el('div', null, 'quick-lesson-word');
  const definition = el('div');
  definition.append(el('strong', word.phrase), el('p', word.meaning));
  const actions = youtubeVocabularyActions(word, cue, playback);
  row.append(definition, actions);
  vocab.append(row);
  if (!practice && cue) {
   const escaped = word.phrase.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
   const pattern = new RegExp(escaped, 'i');
   const sample = [word.example, cue.text].find(text => typeof text === 'string' && pattern.test(text));
   if (sample) practice = [sample.replace(pattern, '________'), sample.match(pattern)[0]];
  }
 }
 if (!featured.length) vocab.append(el('p', vi ? 'Đoạn này chưa có cụm từ.' : 'No chunks for this clip.'));
 host.insertBefore(vocab, overview.nextSibling);
 if (practice) {
  const quiz = el('section', null, 'quick-lesson-block');
  const answer = el('details');
  answer.append(el('summary', vi ? 'Xem đáp án' : 'Show answer'), el('strong', practice[1]));
  quiz.append(el('h3', vi ? 'Thử nhớ' : 'Try to recall'), el('p', practice[0]), answer);
  host.insertBefore(quiz, vocab.nextSibling);
 }
}

const youtubeMindmaps = new WeakMap();

function youtubeMindmap(section, data) {
 const vi = lang === 'vi';
 const button = el('button', '✦ Mindmap');
 button.type = 'button';
 button.setAttribute('aria-expanded', 'false');
 button.setAttribute('aria-controls', section.id);
 section.hidden = true;
 const status = el('p', '', 'note');
 status.setAttribute('role', 'status');
 section.append(status);
 let rendered = false;
 button.disabled = !data.history_id;
 button.onclick = async () => {
  section.hidden = !section.hidden;
  button.setAttribute('aria-expanded', String(!section.hidden));
  if (section.hidden || rendered) return;
  status.textContent = vi ? 'Đang vẽ Mindmap từ phụ đề…' : 'Drawing the Mindmap from captions…';
  let job = youtubeMindmaps.get(data);
  if (!job) {
   job = (async () => {
    const response = await speakyFetch('/api/history/' + encodeURIComponent(data.history_id) + '/youtube-mindmap', {
     method: 'POST',
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw Error(result.detail || 'Mindmap request failed (HTTP ' + response.status + ').');
    if (!result.outline) throw Error('Mindmap response did not include an outline.');
    if (!result.url) youtubeMindmaps.delete(data);
    return result;
   })().catch(error => {
    youtubeMindmaps.delete(data);
    throw error;
   });
   youtubeMindmaps.set(data, job);
  }
  try {
   const { url, outline, image_error } = await job;
   if (!section.isConnected || rendered) return;
   const text = el('details', null, 'youtube-mindmap-outline');
   text.append(el('summary', vi ? 'Đọc nội dung sơ đồ' : 'Read the map as text'));
   const branches = el('ol');
   for (const branch of outline.branches) {
    const item = el('li');
    const points = el('ul');
    for (const point of branch.points) points.append(el('li', point));
    item.append(el('strong', branch.heading), points);
    branches.append(item);
   }
   text.append(branches);
   for (const link of outline.links) {
    const from = outline.branches[link.source - 1].heading;
    const to = outline.branches[link.target - 1].heading;
    text.append(el('p', from + ' → ' + link.label + ' → ' + to));
   }
   let imageError = image_error;
   if (url) {
    const image = el('img', null, 'visual-mindmap');
    image.alt = outline.topic;
    image.src = url;
    try {
     await image.decode();
     if (!section.isConnected || rendered) return;
     const view = el('a', vi ? 'Mở ảnh lớn' : 'Open full-size map');
     view.href = url;
     view.target = '_blank';
     view.rel = 'noopener';
     section.replaceChildren(image, view, text);
     rendered = true;
     return;
    } catch {
     imageError = vi ? 'Không tải được ảnh.' : 'Could not load the image.';
     youtubeMindmaps.delete(data);
    }
   }
   if (!section.isConnected || rendered) return;
   text.open = true;
   const retry = el('button', vi ? 'Thử vẽ lại' : 'Retry image');
   retry.onclick = () => {
    section.hidden = true;
    button.click();
   };
   status.textContent = (vi ? 'Đã tạo dàn ý. Lỗi ở bước vẽ ảnh: ' : 'Outline ready. Image error: ') +
    (imageError || '');
   section.replaceChildren(status, retry, text);
  } catch (error) {
   if (!section.isConnected) return;
   status.textContent = (vi ? 'Chưa tạo được Mindmap: ' : 'Could not create Mindmap: ') + error.message;
   section.replaceChildren(status);
  }
 };
 return button;
}

// Render saved captions without fabricating new sentence timestamps.
// Long captions can have visual line breaks, but remain one playback range.
function transcriptReadableText(value, vi=false) {
 const original = String(value ?? '').replace(/(?:\[|\(|【)\s*SPEAKER[ _-]*\d+\s*(?:\]|\)|】)|^\s*SPEAKER[ _-]*\d+\s*:\s*/gim,' ').trim();
 let clean = original.replace(/[ \t]*[♪♫♬♩]+(?:[ \t]*[♪♫♬♩]+)*[ \t]*/g, original.length > 180 ? '\n' : ' ').replace(/[ \t]+/g, ' ').replace(/\n{2,}/g,'\n').trim();
 if (!clean && original.trim()) return vi ? '[Âm nhạc]' : '[Music]';
 if (clean.length > 180) {
  // Whitespace-only presentation: avoid common abbreviations and decimal points.
  clean = clean.replace(/([.!?])([ \t]+)(?=[A-ZÀ-Ỹ“"‘'])/g, (match, punctuation, spaces, offset, whole) => {
   const prefix = whole.slice(Math.max(0,offset-16),offset+1);
   return punctuation==='.' && /(?:\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|No)\.|\b(?:[A-Za-z]\.){1,})$/i.test(prefix) ? match : punctuation+'\n';
  });
 }
 return clean;
}

function youtubeTranscript(panel, data, highlight) {
 const vi = lang === 'vi';
 const list = el('div', null, 'dialogue youtube-transcript-list clean-transcript');
 const toolbar = el('div', null, 'youtube-transcript-toolbar');
 const custom = el('div', null, 'youtube-transcript-custom');
 toolbar.append(custom);
 panel.append(toolbar);
 const playback = lessonPlayback(custom, data);
 const toggle = el('button', 'Hide translation');
 toggle.type = 'button';
 toggle.setAttribute('aria-pressed','false');
 toggle.onclick = () => {
  const hidden = list.classList.toggle('hide-translation');
  toggle.textContent = hidden ? 'Show translation' : 'Hide translation';
  toggle.setAttribute('aria-pressed', String(hidden));
 };
 const notice = el('p', '', 'note youtube-transcript-status');
 notice.setAttribute('role', 'status');
 const tools = el('div', null, 'youtube-transcript-tools');
 const map = el('section', null, 'youtube-transcript-map');
 map.id = 'youtube-caption-mindmap';
 tools.append(toggle, youtubeMindmap(map, data));
 toolbar.append(tools);
 panel.append(map, notice, list);

 const frame = $('youtubePlayer');
 let controller;
 let activeRows = [];
 const rows = [];
 const translations = new Map((Array.isArray(data.analysis?.segment_translations) ? data.analysis.segment_translations : [])
   .filter(item => item && typeof item.translation === 'string').map(item => [String(item.id), item.translation]));
 function sync(time) {
  if (!list.isConnected) {
   controller?.watch(null);
   return;
  }
  // Highlight the exact active source cue, not the whole merged time
  // envelope. Silence and seeks must clear stale highlights.
  const matches = [];
  for (const entry of rows) {
   const active = entry.anchors.filter(a => Number.isFinite(time) && entry.valid && a.start <= time && time < a.end);
   for (const a of entry.anchors) {
    if (a.node) {
     if (active.includes(a)) a.node.classList.add('is-current-cue');
     else a.node.classList.remove('is-current-cue');
    }
   }
   if (active.length) matches.push({ entry, start: Math.max(...active.map(a=>a.start)) });
  }
  // When native captions overlap, prefer the most recently started cue.
  matches.sort((a,b)=>b.start-a.start);
  const current = matches.length ? [matches[0].entry] : [];
  if (current.length === activeRows.length && current.every((row, index) => row === activeRows[index])) return;
  for (const { row } of activeRows) {
   row.classList.remove('is-playing');
   row.removeAttribute('aria-current');
  }
  for (const { row } of current) {
   row.classList.add('is-playing');
   row.setAttribute('aria-current', 'true');
  }
  activeRows = current;
  if (!current.length) return;
  const row = current[0].row;
  const item = row.getBoundingClientRect();
  const viewport = list.getBoundingClientRect();
  // Scroll only within the transcript, including seeks and reverse jumps.
  if (item.top < viewport.top || item.top >= viewport.bottom || (item.height <= viewport.height && item.bottom > viewport.bottom)) {
   const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
   list.scrollTo({ top: Math.max(0, list.scrollTop + item.top - viewport.top - 8), behavior: reduced ? 'auto' : 'smooth' });
  }
 }
 for (const cue of data.segments) {
  if (!cue || typeof cue.text !== 'string') continue;
  const valid = Number.isFinite(cue.start) && Number.isFinite(cue.end) && cue.start >= 0 && cue.end > cue.start;
  const row = el('article', null, 'utterance timed clean-transcript-row');
  const seconds = valid ? Math.floor(cue.start) : 0;
  const time = valid ? (seconds >= 3600 ? lessonTimestamp(seconds).replace(/^0(?=\d:)/, '') : Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')) : '—';
  const stamp = el('span', time, 'clean-transcript-time');
  const body = el('div', null, 'clean-transcript-body');
  const text = el('p', null, 'youtube-readable-text');
  const sourceCues = Array.isArray(cue.source_cues) ? cue.source_cues.filter(a=>
   a && typeof a.text==='string' && Number.isFinite(a.start) && Number.isFinite(a.end) &&
   a.start>=cue.start && a.end<=cue.end && a.end>a.start) : [];
  const anchors = sourceCues.length > 1 && sourceCues.map(a=>a.text).join(' ')===cue.text
   ? sourceCues.map((a,i)=>{
    const node=el('span',null,'clean-transcript-source-cue');
    if (i) text.append(el('span',' '));
    highlight(node,transcriptReadableText(a.text,vi));
    text.append(node);
    return {...a,node};
   }) : [{start:cue.start,end:cue.end}];
  if (anchors.length===1) highlight(text, transcriptReadableText(cue.text, vi));
  body.append(text);
  if (cue.edge_partial) body.append(el('small',vi?'Mốc phụ đề giao với ranh giới đoạn đã chọn.':'Caption timing crosses the selected clip boundary.','caption-edge-note'));
  const translated = translations.get(String(cue.id));
  if (translated) body.append(el('p', transcriptReadableText(translated, vi), 'translation'));
  const actions = el('div', null, 'clean-transcript-actions');
  const play = el('button', null, 'clean-transcript-play');
  const repeat = el('button', null, 'youtube-line-repeat clean-transcript-repeat');
  // Native Unicode controls keep the interface compact without icon dependencies.
  play.textContent = '▶';
  repeat.textContent = '↻';
  play.type = repeat.type = 'button';
  play.title = (vi ? 'Phát phụ đề tại ' : 'Play caption at ') + time;
  repeat.title = (vi ? 'Lặp phụ đề tại ' : 'Repeat caption at ') + time;
  play.setAttribute('aria-label', play.title);
  repeat.setAttribute('aria-label', repeat.title);
  repeat.setAttribute('aria-pressed', 'false');
  play.disabled = repeat.disabled = true;
  play.onclick = () => { if (valid) playback.run(cue.start, cue.end, false); };
  // Repeat the existing range at any valid length, with no manual input.
  // A coarse caption's entire stored range is looped, never an invented sub-range.
  repeat.onclick = () => { if (valid) playback.run(cue.start, cue.end, true, repeat); };
  actions.append(play, repeat);
  if (valid && cue.end - cue.start > 20) {
   stamp.title = (vi ? 'Mốc của cả đoạn: ' : 'Whole-caption range: ') + lessonTimestamp(cue.start) + ' – ' + lessonTimestamp(cue.end);
   repeat.title += vi ? ' (lặp cả đoạn)' : ' (entire caption range)';
  }
  row.append(stamp, body, actions);
  list.append(row);
  rows.push({ cue, row, play, repeat, valid, anchors });
 }

 if (!frame) {
  notice.textContent = vi ? 'Mở video để đồng bộ phụ đề.' : 'Open the video to synchronise captions.';
  return;
 }
 const onError = () => {
  if (list.isConnected) {
   notice.textContent = vi ? 'Video này không phát được trong trình phát nhúng.' : 'The embedded player could not play this video.';
   for (const { play, repeat } of rows) {
    play.disabled = repeat.disabled = true;
    repeat.setAttribute('aria-pressed','false');
   }
   sync(NaN);
  }
 };
 frame.addEventListener('spokey-player-error', onError, { once: true });
 notice.textContent = vi ? 'Đang kết nối phụ đề với video…' : 'Connecting captions to the video…';
 youtubeController(frame).then(connected => {
  if (!list.isConnected) return;
  controller = connected;
  controller.watch(sync);
  const legacySource=['supadata_native','mixed','openai_transcribe'].includes(data.transcript_source);
  notice.textContent = legacySource
   ? (vi?'Bài cũ dùng nguồn phụ đề khác. Tạo lại bài để dùng Gemini.':'Older lesson uses another caption source. Recreate the lesson to use Gemini.')
   : data.transcript_timing_estimated || data.transcript_source==='gemini_audio'
    ? (vi?'Mốc thời gian do AI ước lượng, có thể lệch so với lời nói.':'AI-estimated timestamps may differ from actual speech.')
    : '';
  if (data.caption_edge_excluded) notice.textContent += ' ' + (vi ? 'Có '+data.caption_edge_excluded+' dòng nằm hoàn toàn ngoài đoạn đã chọn, không đưa vào phụ đề. Kiểm tra lời nói ở đầu/cuối.' : data.caption_edge_excluded+' cues were entirely outside the selected clip and excluded. Check speech at the clip edges.');
  else if (data.caption_edge_clipped) notice.textContent += ' ' + (vi ? 'Đã giới hạn mốc đầu/cuối theo đoạn video.' : 'Clip-edge timestamps were clamped to the selected interval.');
  for (const { valid, play, repeat } of rows) play.disabled = repeat.disabled = !valid;
  if (typeof controller.position === 'function') sync(controller.position());
 }).catch(error => {
  if (list.isConnected) notice.textContent = error.message;
 });
}

async function showNews(){
 const panel=el('section',null,'news-panel');$('workspace').replaceChildren(panel);
 panel.append(el('small','SPEAKY · CURRENT AFFAIRS'),el('h2','The Daily English'),el('p','Stay informed. Speak with confidence.'));
 const status=el('p','Loading cached news…','news-status'), tabs=el('div',null,'news-tabs'), search=el('input'), list=el('div',null,'news-list');search.type='search';search.placeholder='Search headlines…';panel.append(status,tabs,search,list);
 let category='For You',data,bookmarks=[];try{bookmarks=JSON.parse(localStorage.getItem('speakyNewsBookmarks')||'[]')}catch{}if(!Array.isArray(bookmarks))bookmarks=[];
 function draw(){if(!data)return;tabs.replaceChildren();for(const c of [...Object.keys(data.categories),'Saved']){const b=el('button',c);b.classList.toggle('active',category===c);b.onclick=()=>{category=c;draw()};tabs.append(b)}list.replaceChildren();const rows=category==='Saved'?bookmarks:data.categories[category]||[];const q=search.value.toLowerCase();for(const a of rows.filter(a=>(a.title+' '+a.source+' '+(a.description||'')).toLowerCase().includes(q))){const item=el('article',null,'news-item');item.append(el('small',a.source+' · '+new Date(a.published).toLocaleString('en-AU',{timeZone:'Australia/Melbourne'})),el('h3',a.title));if(a.description)item.append(el('p',a.description));const actions=el('div',null,'news-actions'),link=el('a','Read original ↗');try{const u=new URL(a.url);if(['https:','http:'].includes(u.protocol)){link.href=u.href;link.target='_blank';link.rel='noopener noreferrer';actions.append(link)}}catch{}const b=el('button',bookmarks.some(x=>x.url===a.url)?'Saved ✓':'Save');b.onclick=()=>{bookmarks=bookmarks.some(x=>x.url===a.url)?bookmarks.filter(x=>x.url!==a.url):[a,...bookmarks];try{localStorage.setItem('speakyNewsBookmarks',JSON.stringify(bookmarks))}catch{status.textContent='Unable to persist bookmarks on this device.'}draw()};actions.append(b);item.append(actions);list.append(item)}if(!list.children.length)list.append(el('p','No headlines available.'))}
 search.oninput=draw;
 async function load(){try{data=await localAPI('/api/news');if(!panel.isConnected)return;status.textContent=data.disabled?'NewsAPI development feed is unavailable on Railway.':(data.updated?'Last updated: '+new Date(data.updated).toLocaleString('en-AU',{timeZone:'Australia/Melbourne'}):'Waiting for first update')+' · '+data.status+' · 7 AM / 5 PM Melbourne';draw()}catch{status.textContent='Unable to load cached news.'}}
 await load();const timer=setInterval(()=>{if(!panel.isConnected){clearInterval(timer);return}load()},30000);
}
