(async()=>{
 const $=id=>document.getElementById(id);
 const screen=$('screen'),dialog=document.querySelector('dialog');
 const get=async url=>{const r=await fetch(url);if(!r.ok)throw Error();return r.json()};
 let session,all,rows=[],index=0,choice=0,savedOnly=false,rate=1,cc=true,player,ready=false;
 try{
  [all,session]=await Promise.all([get('/api/bee-clips'),get('/api/auth/session')]);
 }catch{$('phrase').textContent='Chưa tải được bài. Hãy thử tải lại trang.';return}
 const topics = Object.entries({
  all:'Tất cả', food:'Ẩm thực', travel:'Du lịch', news:'Tin tức',
  sports:'Thể thao', music:'Âm nhạc', tech:'Công nghệ', office:'Công sở',
  australian:'Tiếng Anh Úc', life:'Đời sống', entertainment:'Giải trí',
  business:'Kinh doanh', science:'Khoa học', podcast:'Podcast', other:'Khác'
 });
 const params = new URLSearchParams(location.search);
 let topic = topics.some(([id])=>id===params.get('topic')) ? params.get('topic') : 'all';
 const belongsTo = (row,id) => id==='all' || (row.topics || ['other']).includes(id);
 const select = $('topic-select');
 function chooseTopic(id){
  topic=id;
  savedOnly=false;
  filter('',false);
 }
 for(const [id,label] of topics){
  const count=all.filter(row=>belongsTo(row,id)).length;
  const option=new Option(label, id);
  select.add(option);
  const button=document.createElement('button');
  button.type='button';
  button.dataset.topic=id;
  button.textContent=label;
  const badge=document.createElement('span');
  badge.textContent=count;
  button.append(badge);
  button.onclick=()=>chooseTopic(id);
  $('topic-buttons').append(button);
 }
 select.onchange=()=>chooseTopic(select.value);
 function updateUrl(phrase){
  const next=new URLSearchParams();
  if(topic!=='all')next.set('topic',topic);
  if(phrase)next.set('q',phrase);
  history.replaceState(null,'',location.pathname+(next.size?'?'+next:''));
 }
 const key='context:'+(session.accountKey||'guest');
 const saved=()=>{try{return new Set(JSON.parse(localStorage.getItem(key)||'[]'))}catch{return new Set()}};
 const join=()=>location.assign('/?join=clips');
 window.SpeakyAuth={public:()=>true,role:()=>session.role,require:join};
 window.SpeakyCommunityHome={focusChatLogin:()=>location.assign('/#chat-room')};
 const current=()=>rows[index];
 const cue=()=>current()?.clips[choice];
 function panel(){
  const box=$('content'),r=current();
  box.replaceChildren();
  if(!r)return;
  function add(tag,text,parent=box){
   const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;
  }
  document.querySelector('aside').scrollTop=0;
  add('h2',r.meaning);
  const a=add('article','');
  add('small','Ví dụ của FluenBee',a);
  add('div',r.example,a);
  add('p',r.vi,a);
  add('div',r.second,a);
  add('p',r.second_vi,a);
  add('strong',r.pattern);
  add('p',r.usage);
  const btn=$('bookmark');
  function updateBookmark(active){
   btn.setAttribute('aria-pressed',String(active));
   btn.querySelector('span').textContent=active?'Đã lưu':'Lưu cụm từ';
  }
  updateBookmark(saved().has(r.phrase));
  btn.onclick=()=>{
   const words=saved();
   words.has(r.phrase)?words.delete(r.phrase):words.add(r.phrase);
   try{localStorage.setItem(key,JSON.stringify([...words]))}catch{$('notice').textContent='Không thể lưu trên thiết bị này.';return}
   if(savedOnly)filter();else updateBookmark(words.has(r.phrase));
  };

 }
 const member=['admin','member'].includes(session.role);
 const guestKey='bee-clip-hearts';
 const clipID=c=>c.video+':'+c.offset;
 let hearts=new Set(),loaded=false;
 const pending=new Set();
 function renderHeart(){
  if(!cue())return;
  const id=clipID(cue()),btn=$('heart'),active=hearts.has(id);
  btn.setAttribute('aria-pressed',String(active));
  btn.disabled=pending.has(id);
  btn.title=active?'Bỏ tim video':'Thả tim video';
 }
 async function loadHearts(){
  hearts=new Set(member?await get('/api/bee-hearts'):JSON.parse(localStorage.getItem(guestKey)||'[]'));
  loaded=true;renderHeart();
 }
 loadHearts().catch(()=>{});
 $('heart').onclick=async()=>{
  if(!cue())return;
  const clip=clipID(cue());
  if(pending.has(clip))return;
  pending.add(clip);renderHeart();
  let liked;
  try{
   if(!loaded)await loadHearts();
   liked=!hearts.has(clip);
   liked?hearts.add(clip):hearts.delete(clip);
   renderHeart();
   if(member){
    const r=await fetch('/api/bee-hearts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({clip,liked})});
    if(!r.ok)throw Error();
   }else localStorage.setItem(guestKey,JSON.stringify([...hearts]));
  }catch{
   if(liked!==undefined)liked?hearts.delete(clip):hearts.add(clip);
   $('notice').textContent='Chưa lưu được lượt tim. Vui lòng thử lại.';
  }finally{pending.delete(clip);renderHeart()}
 };
 function controls(){
  renderHeart();
  const clip=cue();
  Array.from($('dots').children).forEach((dot,i)=>{
   dot.setAttribute('aria-current',String(i===choice));
  });
  $('source').href='https://www.youtube.com/watch?v='+clip.video+'&t='+clip.start+'s';
  $('notice').textContent='';
 }
 function frame(auto){
  const c=cue(),el=document.createElement('iframe');
  el.id='player';el.allow='autoplay; encrypted-media; fullscreen; picture-in-picture';
  el.referrerPolicy='strict-origin-when-cross-origin';el.title=current().phrase+' · '+c.speaker;
  el.src='https://www.youtube.com/embed/'+c.video+'?'+new URLSearchParams({
   start:c.start,end:c.end,enablejsapi:1,origin:location.origin,playsinline:1,autoplay:Number(auto),
   cc_load_policy:cc?1:0,cc_lang_pref:'en',rel:0
  });
  screen.replaceChildren(el);center();
  connect();
 }
 function connect(){
  if(!window.YT?.Player||!cue()||player)return;
  player=new YT.Player('player',{events:{
   onReady:e=>{if(e.target!==player)return;ready=true;player.setPlaybackRate(rate)},
   onStateChange:e=>{
    if(e.target!==player||!cue()||(player.getVideoData?.()?.video_id && player.getVideoData().video_id!==cue().video))return;
    if(e.data===1)player.setPlaybackRate(rate);
    if(e.data===0&&choice+1<current().clips.length)play(choice+1);
   },
   onError:()=>{$('notice').textContent='Video chưa phát được. Chọn đoạn khác hoặc mở video gốc.'},
   onAutoplayBlocked:()=>{$('notice').textContent='Nhấn phát trên video để bắt đầu.'}
  }});
 }
 function dispose(){ready=false;const old=player;player=null;old?.destroy();screen.replaceChildren()}
 function play(i,auto=true){
  if(!current()?.clips[i])return;
  choice=i;controls();
  const c=cue();
  if(ready){
   $('player').title=current().phrase+' · '+c.speaker;
   player.loadVideoById({videoId:c.video,startSeconds:c.start,endSeconds:c.end});
  }else{dispose();frame(auto)}
 }
 function show(i,auto=true){
  index=i;
  const r=current();
  const back=$('library-return');
  back.hidden=!r?.topics?.includes('food');
  if(!back.hidden){
   const target=r.library_view==='phrases' ? {tab:'phrases',word:r.library_root,q:r.phrase} : {q:r.phrase};
   back.href='/bee-library.html?'+new URLSearchParams(target);
  }
  $('empty').hidden=!!r;
  document.querySelector('aside').hidden=!r;
  panel();
  const thread=$('thread');
  if(thread.dataset.id!==r?.thread){
   thread.replaceChildren();
   thread.dataset.id=r?.thread||'';
   if(r)window.SpeakyDiscussion.mount(thread,{publicationId:r.thread});
  }
  renderDots(r?.clips || []);
  if(!r){dispose();updateUrl($('query').value);return}
  $('counter').textContent=(i+1)+'/'+rows.length;
  $('phrase').textContent=r.phrase;
  $('prev').disabled=$('next').disabled=rows.length<2;
  updateUrl(r.phrase);
  play(0,auto);
 }
 function filter(term='',auto=true){
  const q=$('query').value.trim().toLowerCase().replaceAll('’',"'").replace(/\s+/g,' ');
  const ids=saved();
  rows=all.filter(r=>belongsTo(r,topic)&&(!savedOnly||ids.has(r.phrase))&&(r.phrase.includes(q)||r.meaning.toLowerCase().includes(q)));
  $('saved').classList.toggle('selected',savedOnly);$('all').classList.toggle('selected',!savedOnly);
  select.value=topic;
  for(const button of $('topic-buttons').children){
   button.setAttribute('aria-pressed',String(!savedOnly && button.dataset.topic===topic));
  }
  $('empty-message').textContent=q?'Không tìm thấy cụm từ phù hợp.':
   savedOnly?'Bạn chưa lưu cụm từ nào.':'Chủ đề này chưa có cụm từ.';
  show(Math.max(0,rows.findIndex(r=>r.phrase===term)),auto);
 }
 $('all').onclick=$('reset').onclick=()=>{topic='all';savedOnly=false;$('query').value='';filter()};
 $('saved').onclick=()=>{topic='all';savedOnly=true;$('query').value='';filter()};
 let timer;
 $('query').oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>filter(),320)};
 $('replay').onclick=()=>play(choice);
 $('speed').onclick=()=>{
  if(!ready){$('notice').textContent='Chờ trình phát YouTube kết nối.';return}
  rate=rate===1?.75:1;player.setPlaybackRate(rate);$('speed').textContent=rate+'×';
 };
 $('cc').onclick=()=>{
  cc=!cc;$('cc').textContent='CC';$('cc').setAttribute('aria-pressed',String(cc));
  if(ready){if(cc)player.loadModule('captions');else player.unloadModule('captions')}
 };
 const step=d=>{if(rows.length>1)show((index+d+rows.length)%rows.length)};
 $('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
 const viewer=screen.parentElement;
 // Cross-origin video frames can swallow pointer events at their boundary.
 document.addEventListener('pointermove',e=>{
  if(e.pointerType!=='mouse')return;
  const r=viewer.getBoundingClientRect();
  viewer.classList.toggle('over',e.clientX>=r.left-24 && e.clientX<=r.right+24 &&
   e.clientY>=r.top-24 && e.clientY<=r.bottom+24);
 });
 document.addEventListener('mouseleave',()=>viewer.classList.remove('over'));
 function renderDots(clips){
  const buttons=clips.map((clip,i)=>{
   const dot=document.createElement('button');
   dot.type='button';
   dot.setAttribute('aria-label','Đoạn '+(i+1));
   dot.title='Đoạn '+(i+1)+' · '+clip.speaker;
   dot.onclick=()=>play(i);
   return dot;
  });
  $('dots').replaceChildren(...buttons);
 }
 function shiftClip(d){
  const count=current()?.clips.length;
  if(count>1)play((choice+d+count)%count);
 }
 $('previousClip').onclick=()=>shiftClip(-1);
 $('nextClip').onclick=()=>shiftClip(1);
 let last=0,origin;
 function swipe(x,y){
  if(Math.max(Math.abs(x),Math.abs(y))<4)return;
  const now=Date.now(),fresh=now-last>400;
  last=now;
  if(!fresh)return;
  if(Math.abs(x)>Math.abs(y))shiftClip(Math.sign(x));
  else step(Math.sign(y));
 }
 function center(){
  screen.scrollTo(screen.clientWidth,screen.clientHeight);
 }
 screen.onscroll=()=>{
  if(!cue())return;
  const dx=screen.scrollLeft-screen.clientWidth,dy=screen.scrollTop-screen.clientHeight;
  if(!dx&&!dy)return;
  center();swipe(dx,dy);
 };
 new ResizeObserver(center).observe(screen);
 document.addEventListener('wheel',e=>{
  if(e.ctrlKey||e.target.closest('aside,dialog,nav,input')||dialog.open)return;
  e.preventDefault();swipe(e.deltaX,e.deltaY);
 },{passive:false});
 $('stage').ontouchstart=e=>{origin=e.touches.length===1?e.touches[0]:null};
 $('stage').ontouchend=e=>{
  if(!origin)return;
  const dx=origin.clientX-e.changedTouches[0].clientX,dy=origin.clientY-e.changedTouches[0].clientY;
  origin=null;
  if(Math.max(Math.abs(dx),Math.abs(dy))>42){e.preventDefault();swipe(dx,dy)}
 };
 document.onkeydown=e=>{
  if(dialog.open||e.target.closest('input,textarea,select,aside,#topic-buttons'))return;
  if(e.altKey||e.metaKey||e.ctrlKey)return;
  if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();shiftClip(e.key==='ArrowRight'?1:-1)}
  if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();step(e.key==='ArrowDown'?1:-1)}
 };
 $('propose').onclick=()=>{
  if(!['member','admin'].includes(session.role)){join();return}
  if(ready)player.pauseVideo();
  $('suggestion').value=$('query').value;
  $('response').textContent='Cụm từ sẽ được xét duyệt khi có đủ video đã xác minh.';
  dialog.showModal();$('suggestion').focus();
 };
 $('submit').onclick=async()=>{
  const phrase=$('suggestion').value.trim();
  if(!phrase)return;
  if(all.some(r=>r.phrase===phrase.toLowerCase())){dialog.close();topic='all';savedOnly=false;$('query').value='';filter(phrase.toLowerCase());return}
  try{
   const result=await fetch('/api/bee-suggestions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phrase})});
   $('response').textContent=result.ok?'Đã nhận đề xuất.':'Kiểm tra lại cụm từ tiếng Anh và tài khoản.';
  }catch{$('response').textContent='Chưa gửi được. Vui lòng thử lại.'}
 };
 $('queue').hidden=session.role!=='admin';
 $('queue').onclick=async()=>{
  dialog.showModal();
  $('response').textContent='Đang tải đề xuất…';
  try{
   const rows=await get('/api/admin/bee-suggestion-sources');
   const results=rows.map(row=>{
    const entry=document.createElement('div');
    const title=document.createElement('strong');
    title.textContent=row.phrase;
    entry.append(title);
    if(!row.videos?.length){
     const status=document.createElement('p');
     status.textContent=row.videos?'Chưa tìm thấy video từ các kênh ưu tiên.':'Đang chờ tìm video.';
     entry.append(status);
    }else{
     const list=document.createElement('ul');
     for(const video of row.videos){
      const item=document.createElement('li');
      const link=document.createElement('a');
      link.href='https://www.youtube.com/watch?v='+encodeURIComponent(video.video_id);
      link.target='_blank';
      link.rel='noopener noreferrer';
      link.textContent=video.channel+' · '+video.title;
      item.append(link);
      list.append(item);
     }
     entry.append(list);
    }
    return entry;
   });
   $('response').replaceChildren(...(results.length?results:['Chưa có đề xuất.']));
  }
  catch{$('response').textContent='Không thể tải danh sách.'}
 };
 const term=(params.get('q')||'').toLowerCase();
 if(term&&!all.some(r=>r.phrase===term))$('query').value=term;
 filter(term,false);
 window.onYouTubeIframeAPIReady=connect;
 const api=document.createElement('script');api.src='https://www.youtube.com/iframe_api';document.head.append(api);
})();
