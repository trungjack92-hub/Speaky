(async()=>{
 const $=id=>document.getElementById(id);
 const screen=$('screen'),dialog=document.querySelector('dialog');
 const get=async url=>{const r=await fetch(url);if(!r.ok)throw Error();return r.json()};
 let session,all,rows=[],index=0,choice=0,savedOnly=false,talking=false,rate=1,cc=true,player,ready=false;
 try{
  [all,session]=await Promise.all([get('/api/bee-clips'),get('/api/auth/session')]);
 }catch{$('phrase').textContent='Chưa tải được bài. Hãy thử tải lại trang.';return}
 const key='context:'+(session.accountKey||'guest');
 const saved=()=>{try{return new Set(JSON.parse(localStorage.getItem(key)||'[]'))}catch{return new Set()}};
 const join=()=>location.assign('/?join=clips');
 window.SpeakyAuth={public:()=>true,role:()=>session.role,require:join};
 window.SpeakyCommunityHome={focusChatLogin:()=>location.assign('/#chat-room')};
 const current=()=>rows[index];
 const cue=()=>current()?.clips[choice];
 function panel(){
  const box=$('content'),r=current();
  $('words').classList.toggle('selected',!talking);
  $('talk').classList.toggle('selected',talking);
  box.replaceChildren();
  if(!r)return;
  if(talking){window.SpeakyDiscussion.mount(box,{publicationId:r.thread});return}
  function add(tag,text,parent=box){
   const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;
  }
  document.querySelector('aside').scrollTop=0;
  add('h2',r.meaning);
  const a=add('article','');
  add('small','Ví dụ của FluenBee',a);
  add('div',r.example,a);
  add('p',r.vi,a);
  add('strong',r.pattern);
  add('p',r.usage);
  const btn=add('button',saved().has(r.phrase)?'♥ Đã lưu':'♡ Lưu cụm từ');
  btn.className='pill';
  btn.onclick=()=>{
   const words=saved();
   words.has(r.phrase)?words.delete(r.phrase):words.add(r.phrase);
   try{localStorage.setItem(key,JSON.stringify([...words]))}catch{$('notice').textContent='Không thể lưu trên thiết bị này.';return}
   if(savedOnly)filter();else panel();
  };
  add('p','Bật CC để đọc phụ đề của video gốc.');
 }
 const stamp=t=>Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
 function controls(){
  const clip=cue();
  $('choices').replaceChildren();
  current().clips.forEach((c,i)=>{
   const b=document.createElement('button');b.textContent=(i+1)+' · '+c.speaker;
   const time=document.createElement('small');time.textContent=stamp(c.start)+' – '+stamp(c.end);b.append(time);
   b.classList.toggle('selected',i===choice);b.setAttribute('aria-pressed',i===choice);
   b.onclick=()=>play(i);$('choices').append(b);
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
  screen.replaceChildren(el);screen.scrollTop=screen.clientHeight;
  connect();
 }
 function connect(){
  if(!window.YT?.Player||!cue()||player)return;
  player=new YT.Player('player',{events:{
   onReady:e=>{if(e.target!==player)return;ready=true;player.setPlaybackRate(rate)},
   onStateChange:e=>{
    if(e.target!==player||!cue()||(player.getVideoData?.()?.video_id && player.getVideoData().video_id!==cue().video))return;
    if(e.data===1)player.setPlaybackRate(rate);
    if(e.data===0){if(choice<2)play(choice+1);else $('notice').textContent='Đã xem cả 3 đoạn. Cuộn xuống để học cụm tiếp theo.'}
   },
   onError:()=>{$('notice').textContent='Video chưa phát được. Chọn đoạn khác hoặc mở video gốc.'},
   onAutoplayBlocked:()=>{$('notice').textContent='Nhấn phát trên video để bắt đầu.'}
  }});
 }
 function dispose(){ready=false;const old=player;player=null;old?.destroy();screen.replaceChildren()}
 function play(i,auto=true){
  if(!current())return;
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
  $('empty').hidden=!!r;
  document.querySelector('aside').hidden=!r;
  panel();
  if(!r){dispose();history.replaceState(null,'','?q='+encodeURIComponent($('query').value));return}
  $('counter').textContent=(i+1)+'/'+rows.length;
  $('phrase').textContent=r.phrase;
  $('prev').disabled=$('next').disabled=rows.length<2;
  history.replaceState(null,'','?q='+encodeURIComponent(r.phrase));
  play(0,auto);
 }
 function filter(term='',auto=true){
  const q=$('query').value.trim().toLowerCase().replaceAll('’',"'").replace(/\s+/g,' ');
  const ids=saved();
  rows=all.filter(r=>(!savedOnly||ids.has(r.phrase))&&(r.phrase.includes(q)||r.meaning.toLowerCase().includes(q)));
  $('saved').classList.toggle('selected',savedOnly);$('all').classList.toggle('selected',!savedOnly);
  show(Math.max(0,rows.findIndex(r=>r.phrase===term)),auto);
 }
 $('all').onclick=$('reset').onclick=()=>{savedOnly=false;$('query').value='';filter()};
 $('saved').onclick=()=>{savedOnly=true;$('query').value='';filter()};
 let timer;
 $('query').oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>filter(),320)};
 $('words').onclick=()=>{talking=false;panel()};
 $('talk').onclick=()=>{talking=true;panel()};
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
 let last=0,y;
 function swipe(delta){
  const now=Date.now();if(now-last>400)step(Math.sign(delta));last=now;
 }
 screen.onscroll=()=>{
  const delta=screen.scrollTop-screen.clientHeight;
  if(!cue()||Math.abs(delta)<4)return;
  screen.scrollTop=screen.clientHeight;swipe(delta);
 };
 new ResizeObserver(()=>{if(cue())screen.scrollTop=screen.clientHeight}).observe(screen);
 document.addEventListener('wheel',e=>{
  if(e.ctrlKey||e.target.closest('aside,dialog,nav')||dialog.open||Math.abs(e.deltaY)<5)return;
  e.preventDefault();swipe(e.deltaY);
 },{passive:false});
 $('stage').ontouchstart=e=>y=e.touches[0].clientY;
 $('stage').ontouchend=e=>{const d=y-e.changedTouches[0].clientY;if(Math.abs(d)>48)swipe(d)};
 document.onkeydown=e=>{
  if(dialog.open||e.target.closest('input,textarea,select,aside'))return;
  if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();step(e.key==='ArrowDown'?1:-1)}
 };
 $('propose').onclick=()=>{
  if(!['member','admin'].includes(session.role)){join();return}
  if(ready)player.pauseVideo();
  $('suggestion').value=$('query').value;
  $('response').textContent='Cụm từ sẽ được xét duyệt khi có đủ ba đoạn video.';
  dialog.showModal();$('suggestion').focus();
 };
 $('submit').onclick=async()=>{
  const phrase=$('suggestion').value.trim();
  if(!phrase)return;
  if(all.some(r=>r.phrase===phrase.toLowerCase())){dialog.close();savedOnly=false;$('query').value='';filter(phrase.toLowerCase());return}
  try{
   const result=await fetch('/api/bee-suggestions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phrase})});
   $('response').textContent=result.ok?'Đã nhận đề xuất.':'Kiểm tra lại cụm từ tiếng Anh và tài khoản.';
  }catch{$('response').textContent='Chưa gửi được. Vui lòng thử lại.'}
 };
 $('queue').hidden=session.role!=='admin';
 $('queue').onclick=async()=>{
  dialog.showModal();
  try{$('response').textContent=(await get('/api/admin/bee-suggestions')).join(' · ')||'Chưa có đề xuất.'}
  catch{$('response').textContent='Không thể tải danh sách.'}
 };
 const term=(new URLSearchParams(location.search).get('q')||'').toLowerCase();
 if(term&&!all.some(r=>r.phrase===term))$('query').value=term;
 filter(term,false);
 window.onYouTubeIframeAPIReady=connect;
 const api=document.createElement('script');api.src='https://www.youtube.com/iframe_api';document.head.append(api);
})();
