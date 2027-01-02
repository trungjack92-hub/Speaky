(async()=>{
 const $=id=>document.getElementById(id);
 const examples={
  General:['What caught your eye?','Điều gì thu hút bạn?','catch your eye','thu hút sự chú ý'],
  Sports:['What a close game!','Trận đấu sát nút quá!','close game','trận đấu sát nút'],
  Science:['How does it work?','Nó hoạt động thế nào?','work','hoạt động'],
  Travel:['How far away is it?','Chỗ đó cách đây bao xa?','far away','xa'],
  Technology:['Let’s try it out.','Thử dùng xem nào.','try out','dùng thử'],
  'Food & Drink':['What does it taste like?','Vị của nó thế nào?','taste','có vị'],
  'Australian English':['No worries at all.','Không sao đâu.','no worries','không sao'],
  Business:['Let’s get down to business.','Vào việc thôi.','get down to','bắt tay vào'],
  'Daily Life':['I’m on my way.','Mình đang đến.','on my way','đang trên đường'],
  Podcasts:['That makes sense.','Nghe hợp lý đấy.','make sense','hợp lý'],
  Entertainment:['That made my day!','Điều đó làm mình vui cả ngày!','make my day','làm mình vui']
 };
 let all=[],list=[],index=0,tab='learn',onlySaved=false,key,session,toast,recording,audioURL;
 const notice=msg=>{
  const el=document.querySelector('output');el.hidden=false;el.textContent=msg;
  clearTimeout(toast);toast=setTimeout(()=>el.hidden=true,2300);
 };
 const get=async url=>{const r=await fetch(url);if(!r.ok)throw Error();return r.json()};
 try{
  [all,session]=await Promise.all([get('/api/bee-clips'),get('/api/auth/session')]);
  key='bee-clips:'+session.accountKey;
 }catch{$('wait').textContent='Không thể tải clip. Vui lòng tải lại trang.';return}
 window.SpeakyAuth={public:()=>true,role:()=>session.role,require:()=>location.assign('/?join=clips')};
 window.SpeakyCommunityHome={focusChatLogin:()=>location.assign('/#chat-room')};
 function saved(){try{return JSON.parse(localStorage.getItem(key)||'[]')}catch{return []}}
 function save(id){
  const ids=new Set(saved());ids.has(id)?ids.delete(id):ids.add(id);
  try{localStorage.setItem(key,JSON.stringify([...ids]))}catch{notice('Trình duyệt chưa cho phép lưu');return}
  notice(ids.has(id)?'Đã lưu trên thiết bị này':'Đã bỏ lưu');
 }
 function stop(){
  window.speechSynthesis?.cancel();
  if(recording?.state==='recording')recording.stop();
  if(audioURL)URL.revokeObjectURL(audioURL);
 }
 function pauseClip(){
  $('screen').querySelector('iframe')?.contentWindow.postMessage(JSON.stringify({
   event:'command',func:'pauseVideo',args:[]
  }),'https://www.youtube.com');
 }
 function speak(text){
  pauseClip();
  if(!window.speechSynthesis)return notice('Thiết bị chưa hỗ trợ đọc câu');
  speechSynthesis.cancel();
  const u=new SpeechSynthesisUtterance(text);u.lang='en-US';u.rate=.85;speechSynthesis.speak(u);
 }
 async function record(button,box){
  if(recording?.state==='recording'){recording.stop();return}
  pauseClip();
  let stream;
  try{
   stream=await navigator.mediaDevices.getUserMedia({audio:true});
   if(!button.isConnected){stream.getTracks().forEach(t=>t.stop());return}
   const rec=recording=new MediaRecorder(stream);
   rec.ondataavailable=e=>{
    if(!button.isConnected)return;
    if(audioURL)URL.revokeObjectURL(audioURL);
    const audio=document.createElement('audio');audio.controls=true;audio.style.width='100%';
    audio.src=audioURL=URL.createObjectURL(e.data);box.replaceChildren(audio);
   };
   rec.onstop=()=>{stream.getTracks().forEach(t=>t.stop());button.textContent='Ghi âm lại'};
   rec.start();button.textContent='■ Dừng';
   setTimeout(()=>{if(rec.state==='recording')rec.stop()},15000);
  }catch{stream?.getTracks().forEach(t=>t.stop());notice('Cần quyền micro và trình duyệt hỗ trợ ghi âm')}
 }
 function contextLink(text,video,label){
  const a=document.createElement('a');
  a.href='/bee-context.html?'+new URLSearchParams({q:text,from:video});
  a.textContent=label||text;a.style.color='#f1d496';return a;
 }
 function captionLinks(host,c){
  get('/api/bee-context?video='+encodeURIComponent(c.video)).then(rows=>{
   if(!host.isConnected||!rows.length)return;
   const heading=document.createElement('strong');heading.textContent='Phụ đề · Chọn từ để xem trong video khác';
   host.append(heading);
   for(const row of rows[0].segments){
    const line=document.createElement('p');
    for(const token of row.text.split(/([a-zA-Z]+(?:['’][a-zA-Z]+)?)/))
     line.append(/^[a-zA-Z]/.test(token)?contextLink(token,c.video):token);
    host.append(line);
   }
  }).catch(()=>{});
 }
 function panel(){
  stop();
  const c=list[index],box=$('content');box.replaceChildren();
  for(const id of ['learn','words','talk'])$(id).classList.toggle('selected',tab===id);
  if(!c){$('screen').textContent='Không có clip phù hợp.';return;}
  if(tab==='talk'){window.SpeakyDiscussion.mount(box,{publicationId:c.thread});return}
  const [sentence,vi,phrase,meaning]=examples[c.topic]||examples.General;
  const add=(tag,text,parent=box,fn)=>{
   const el=document.createElement(tag);el.textContent=text;parent.append(el);
   if(fn){el.onclick=fn;el.className='pill'}return el;
  };
  add('small',c.topic+'  ·  '+c.duration+' giây');
  const title=add('h2','');
  for(const token of c.title.split(/([a-zA-Z]+(?:['’][a-zA-Z]+)?)/)){
   if(!/^[a-zA-Z]/.test(token)){title.append(token);continue}
   const word=contextLink(token,c.video);title.append(word);
   word.title='Bee Context · '+token;
  }
  const link=add('a',c.channel+' ↗');link.href='https://www.youtube.com/watch?v='+c.video;link.target='_blank';link.rel='noopener';
  const card=add('article','');
  add('small',tab==='learn'?'Câu luyện theo chủ đề':'Cụm từ theo chủ đề',card);
  add('br','',card);
  const line=add('button',tab==='learn'?sentence:phrase,card);
  line.onclick=()=>{if(tab==='learn')$('words').click();else speak(phrase)};
  add('p',tab==='learn'?vi:meaning,card);
  add('button','▷ Nghe lại',card,()=>speak(tab==='learn'?sentence:phrase));
  if(tab==='learn'){
   const rec=add('button','Ghi âm',card,()=>record(rec,playback));
   const playback=add('div','',card);
   add('p','Bản ghi tối đa 15 giây, chỉ phát trên thiết bị này.');
   add('small','Bật CC trong video nếu có phụ đề. Chọn câu luyện để xem cụm từ.');
  }else{
   const id='word:'+phrase;
   add('button',saved().includes(id)?'Bỏ lưu':'Lưu cụm từ',card,()=>{save(id);panel()});
   add('strong','Đã lưu trên thiết bị');
   for(const [, ,word,def] of Object.values(examples))if(saved().includes('word:'+word))add('p',word+' · '+def);
  }
  const more=contextLink(phrase,c.video,'Xem “'+phrase+'” trong video khác ↗');
  more.className='pill';box.append(more);
  captionLinks(add('div',''),c);
  add('p','Chọn từ trong tiêu đề để tìm trên Bee Context.');
  const dict=add('a','Tra “'+phrase+'” trên Cambridge ↗');
  dict.href='https://dictionary.cambridge.org/dictionary/english-vietnamese/'+encodeURIComponent(phrase);dict.target='_blank';dict.rel='noopener';
  add('br','');
  add('button',onlySaved?'Tất cả clip':'♡ Clip đã lưu',box,filterSaved);
 }
 function show(i){
  index=i;const c=list[i];panel();
  $('screen').replaceChildren();
  $('counter').textContent=c?(i+1)+'/'+list.length:'0';
  $('save').textContent=c&&saved().includes(c.video)?'♥':'♡';
  $('prev').disabled=$('next').disabled=list.length<2;
  $('save').disabled=$('share').disabled=!c;
  $("source").hidden=!c; if(c)$("source").href='https://www.youtube.com/watch?v='+c.video;
  if(!c){
   $('screen').textContent='Không có clip phù hợp.';
   const reset=document.createElement('button');reset.textContent='Xem tất cả';
   reset.onclick=()=>{onlySaved=false;$('query').value='';filter()};$('content').append(reset);return
  }
  const frame=document.createElement('iframe');frame.title=c.title;
  frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';
  frame.referrerPolicy='strict-origin-when-cross-origin';
  frame.src='https://www.youtube.com/embed/'+c.video+'?playsinline=1&autoplay=1&mute=1&cc_load_policy=1&cc_lang_pref=en&rel=0&enablejsapi=1&origin='+encodeURIComponent(location.origin);
  const screen=$("screen");
  screen.append(frame);
  screen.scrollTop=screen.clientHeight;
  history.replaceState(null,'','#'+c.video);
 }
 function filter(initial){
  const q=$('query').value.trim().toLowerCase(),ids=saved();
  list=all.filter(c=>(!onlySaved||ids.includes(c.video))&&[c.topic,c.channel,c.title].join(' ').toLowerCase().includes(q));
  $('saved').classList.toggle('selected',onlySaved);
  show(Math.max(0,list.findIndex(c=>c.video===initial)));
 }
 function filterSaved(){onlySaved=!onlySaved;filter()}
 $('saved').onclick=filterSaved;
 $('save').onclick=()=>{save(list[index].video);if(onlySaved)filter();else $('save').textContent=saved().includes(list[index].video)?'♥':'♡'};
 $('share').onclick=async()=>{try{await navigator.clipboard.writeText(location.href);notice('Đã sao chép liên kết')}catch{prompt('Liên kết clip',location.href)}};
 for(const id of ['learn','words','talk'])$(id).onclick=()=>{tab=id;panel()};
 const step=d=>{if(list.length>1)show((index+d+list.length)%list.length)};
 $('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
 let timer;
 $('query').oninput=()=>{clearTimeout(timer);timer=setTimeout(filter,350)};
 document.onkeydown=e=>{
  if(e.target.closest('input,textarea,select,aside'))return;
  if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();step(e.key==='ArrowDown'?1:-1)}
 };
 let last=0,y;
 const screen=$("screen");
 screen.addEventListener("scroll",()=>{
  const delta=screen.scrollTop-screen.clientHeight;
  if(!screen.querySelector("iframe")||Math.abs(delta)<4)return;
  screen.scrollTop=screen.clientHeight;
  const now=Date.now();if(now-last>380)step(Math.sign(delta));last=now;
 });
 document.addEventListener('wheel',e=>{
  if(e.ctrlKey||e.target.closest('aside')||Math.abs(e.deltaY)<5)return;
  e.preventDefault();const now=Date.now();if(now-last>380)step(Math.sign(e.deltaY));last=now;
 },{passive:false});
 document.querySelector('.tools').ontouchstart=e=>y=e.touches[0].clientY;
 document.querySelector('.tools').ontouchend=e=>{const d=y-e.changedTouches[0].clientY;if(Math.abs(d)>46)step(Math.sign(d))};
 window.addEventListener('pagehide',stop);
 new ResizeObserver(()=>{if(screen.querySelector('iframe'))screen.scrollTop=screen.clientHeight}).observe(screen);
 filter(location.hash.slice(1));
})();
