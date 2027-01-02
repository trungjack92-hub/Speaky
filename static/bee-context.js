(()=>{
 const $=id=>document.getElementById(id), one=selector=>document.querySelector(selector);
 const input=one('input'),player=$('player'), params=new URLSearchParams(location.search);
 const source=params.get('from');
 if(/^[\w-]{11}$/.test(source||''))$('back').href+='#'+source;
 let items=[],index=0,query='',request=0,speed=1,rec,url,key='context:guest';
 const saved=()=>{try{return JSON.parse(localStorage.getItem(key)||'[]')}catch{return []}};
 function button(parent,label,fn){
  const b=document.createElement('button');b.textContent=label;b.onclick=fn;parent.append(b);return b;
 }
 function library(){
  $('library').replaceChildren();
  const words=saved();
  if(!words.length)$('library').textContent='Chưa có cụm từ nào.';
  words.forEach(w=>button($('library'),w,()=>search(w)));
  $('save').textContent=words.includes(query)?'Bỏ lưu':'♡ Lưu “'+query+'”';
 }
 $('save').onclick=()=>{
  const words=new Set(saved());words.has(query)?words.delete(query):words.add(query);
  try{localStorage.setItem(key,JSON.stringify([...words]));library()}catch{$('message').textContent='Trình duyệt không cho phép lưu.'}
 };
 function stop(){
  if(rec?.state==='recording')rec.stop();
  if(url)URL.revokeObjectURL(url);
  one('audio').pause();one('audio').hidden=true;
  $('message').textContent='';
  player.replaceChildren();
 }
 function command(func,args=[]){
  player.querySelector('iframe')?.contentWindow.postMessage(JSON.stringify({event:'command',func,args}),'https://www.youtube.com');
 }
 function play(auto){
  const {video,title,hit,credit}=items[index];
  const start=Math.max(0,Math.floor(hit.start)),end=Math.max(start+5,Math.ceil(hit.end));
  player.replaceChildren();
  if(credit){
   const frame=document.createElement('iframe');frame.title=title;frame.allow='autoplay; fullscreen';
   frame.src='https://www.youtube.com/embed/'+video+'?start='+start+'&end='+end+'&playsinline=1&enablejsapi=1&origin='+encodeURIComponent(location.origin)+'&autoplay='+Number(auto);
   player.append(frame);
   frame.onload=()=>command('setPlaybackRate',[speed]);
  }else{
   const v=document.createElement('video');
   v.controls=true;v.playsInline=true;v.src='/context/'+video+'.mp4';v.playbackRate=speed;
   v.addEventListener('loadedmetadata',()=>{v.currentTime=Math.max(0,Math.min(hit.start-.45,v.duration-5));v.playbackRate=speed},{once:true});
   player.append(v);
   if(auto)v.play().catch(()=>{});
  }
 }
 function render(i,auto=true){
  stop();index=i;
  const item=items[i],{hit,credit}=item;
  $('count').textContent=(i+1)+' / '+items.length;
  $('next').disabled=$('prev').disabled=items.length<2;
  $('time').textContent=item.title+' · '+hit.start.toFixed(1)+' s';
  $('credit').textContent=credit?[credit.creator,credit.title,credit.basis,credit.credit,credit.changes].join(' · '):'FluenBee Originals · Hội thoại bằng giọng tổng hợp';
  if(credit){const a=document.createElement('a');a.href=credit.source;a.textContent=' ↗ YouTube';$('credit').append(a)}
  const h=one('h2');h.replaceChildren();
  const words=s=>Array.from(s.matchAll(/[a-z0-9]+(?:['’][a-z0-9]+)*/gi));
  const norm=s=>s.toLowerCase().replaceAll('’',"'");
  const terms=words(query).map(m=>norm(m[0])),tokens=words(hit.text);
  const start=tokens.findIndex((_,j)=>terms.every((w,k)=>w===norm(tokens[j+k]?.[0]||'')));
  let pos=0;
  tokens.forEach((m,j)=>{
   h.append(hit.text.slice(pos,m.index));
   const a=document.createElement('a');a.href='?q='+encodeURIComponent(m[0]);a.textContent=m[0];
   a.onclick=e=>{e.preventDefault();search(m[0])};
   if(j>=start&&j<start+terms.length){const mark=document.createElement('mark');mark.append(a);h.append(mark)}else h.append(a);
   pos=m.index+m[0].length;
  });
  h.append(hit.text.slice(pos));$('vi').textContent=hit.vi||'';
  $('others').replaceChildren();
  items.forEach((v,k)=>{if(k!==i)button($('others'),v.title+'  ↗',()=>render(k))});
  play(auto);library();
 }
 async function search(value,push=true){
  const id=++request;
  stop();items=[];$('study').hidden=true;
  input.value=query=value.trim().toLowerCase();
  if(push)history.pushState(null,'','?q='+encodeURIComponent(query)+(source?'&from='+encodeURIComponent(source):''));
  $('status').textContent='Đang tìm…';
  try{
   const r=await fetch('/api/bee-context?q='+encodeURIComponent(query));
   if(!r.ok)throw Error();
   const rows=await r.json();if(id!==request)return;
   items=rows.sort((a,b)=>Number(a.video===source)-Number(b.video===source));
   $('status').textContent=items.length?items.length+' video · Cuộn hoặc vuốt để chuyển ví dụ':'Chưa có câu khớp trong kho được phép sử dụng. Thử cụm từ gợi ý ở trên.';
   if(items.length){$('study').hidden=false;render(0,push)}
  }catch{if(id===request)$('status').textContent='Không thể tìm kiếm. Hãy thử lại.'}
 }
 $('repeat').onclick=()=>play(true);
 $('speed').onclick=()=>{
  speed=speed===1?.75:1;$('speed').textContent=speed+'×';
  const v=player.querySelector('video');if(v)v.playbackRate=speed;else command('setPlaybackRate',[speed]);
 };
 const step=d=>{if(items.length>1)render((index+d+items.length)%items.length)};
 $('next').onclick=()=>step(1);$('prev').onclick=()=>step(-1);
 let last=0,y;
 one('section').addEventListener('wheel',e=>{
  if(e.ctrlKey||items.length<2||Math.abs(e.deltaY)<4)return;
  e.preventDefault();const now=Date.now();if(now-last>450)step(Math.sign(e.deltaY));last=now;
 },{passive:false});
 player.style.touchAction='pan-x';
 player.ontouchstart=e=>y=e.touches[0].clientY;
 player.ontouchend=e=>{const d=y-e.changedTouches[0].clientY;if(Math.abs(d)>55)step(Math.sign(d))};
 document.onkeydown=e=>{if(e.target===input)return;if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();step(e.key==='ArrowDown'?1:-1)}};
 $('mic').onclick=async()=>{
  if(rec?.state==='recording'){rec.stop();return}
  const target=player.firstChild;target?.pause?.();command('pauseVideo');
  let stream;$('mic').disabled=true;
  try{
   stream=await navigator.mediaDevices.getUserMedia({audio:true});
   if(!target.isConnected){stream.getTracks().forEach(t=>t.stop());return}
   const r=rec=new MediaRecorder(stream);
   r.ondataavailable=e=>{
    if(!target.isConnected)return;
    if(url)URL.revokeObjectURL(url);
    one('audio').src=url=URL.createObjectURL(e.data);one('audio').hidden=false;
   };
   r.onstop=()=>{stream.getTracks().forEach(t=>t.stop());$('mic').textContent='Ghi âm'};
   r.start();$('mic').textContent='■ Dừng';$('message').textContent='Tối đa 15 giây · Chỉ trên thiết bị này';
   setTimeout(()=>{if(r.state==='recording')r.stop()},15000);
  }catch{stream?.getTracks().forEach(t=>t.stop());$('message').textContent='Không thể truy cập micro.'}
  finally{$('mic').disabled=false}
 };
 one('form').onsubmit=e=>{e.preventDefault();search(input.value)};
 for(const w of ['figure out','call it a day','pick up','on my way','take your time','make sense'])button(one('nav'),w,()=>search(w));
 const load=()=>search(new URLSearchParams(location.search).get('q')||'figure out',false);
 window.onpopstate=load;
 window.onpagehide=stop;
 window.onpageshow=e=>{if(e.persisted)load()};
 fetch('/api/auth/session').then(r=>r.json()).then(s=>{key='context:'+(s.accountKey||'guest');library()}).catch(library);
 load();
})();
