/* Listening Lab V1 — caption-grounded exercises, no new AI requests. */
(() => {
'use strict';
const rules = [
 {id:'weak_forms',name:['Từ chức năng đọc yếu','Weak forms'],pattern:/\b(?:and|of|to|for|can|was|were|the|a)\b/gi,heard:'and → /ən/; to → /tə/',why:['Từ không nhấn có thể ngắn và yếu hơn. Bắt các từ mang trọng âm trước.','Unstressed function words can be shorter and quieter. Listen for stressed words first.'],examples:['We need to go now.','A cup of tea, please.']},
 {id:'linking',name:['Nối âm','Consonant–vowel linking'],pattern:/\b(?:[a-z]+[bcdfgklmnprstvz])\s+(?:[aeiou][a-z]+)\b/gi,heard:'came out → came‿out',why:['Phụ âm cuối có thể nối liền với nguyên âm đầu từ sau. Nghe cả cụm thay vì từng từ.','A final consonant may flow into the next vowel. Listen for the chunk, not individual words.'],examples:['Pick it up.','Come over after work.']},
 {id:'contractions',name:['Dạng rút gọn','Contractions'],pattern:/\b[a-z]+(?:['’](?:t|s|re|ve|ll|d|m))\b/gi,heard:"we’re → we are; I’ve → I have",why:['Những từ rút gọn thường chiếm một âm tiết hoặc một nhịp rất ngắn.','Contractions often occupy a single short beat.'],examples:["We're almost there.","I've already seen it."]},
 {id:'t_glottal',name:['Âm t có thể biến thành âm tắc họng','Possible glottal T'],pattern:/\b(?:better|little|bottle|getting|important|football|water|city|pretty|lot|what|right|that)\b/gi,heard:'better → beʔer (in some accents)',why:['Một số giọng thay /t/ bằng /ʔ/ ở vị trí phù hợp. Không thể khẳng định từ phụ đề; hãy tự nghe đối chiếu.','Some accents replace /t/ with /ʔ/ in certain positions. Captions cannot establish whether this speaker does it.'],examples:['A little bit better.','Put the bottle down.']},
 {id:'h_drop',name:['Âm h có thể yếu hoặc mất','Possible H-dropping'],pattern:/\b(?:him|her|his|have|has|half|hand|home)\b/gi,heard:"tell him → tell ’im (possible)",why:['Trong lời nói nhanh hoặc một số giọng, /h/ có thể yếu hoặc mất. Đây là khả năng, không phải kết quả phân tích audio.','In fast speech or some accents /h/ can weaken or disappear. This is a possibility, not an audio finding.'],examples:['Tell him to call me.','Give her a hand.']},
 {id:'strut_foot',name:['Nguyên âm vùng miền','Regional vowels'],pattern:/\b(?:cup|love|much|luck|courage|up|bus|sun)\b/gi,heard:'cup → /kʊp/ (some northern English accents)',why:['Một số giọng miền Bắc Anh không phân biệt FOOT và STRUT như giọng khác. Chỉ dùng như gợi ý đối chiếu, không suy đoán giọng người nói.','Some northern English accents lack the FOOT–STRUT split. Use as a listening hypothesis, not an accent identification.'],examples:['Good luck with the new job.','I love a cup of tea.']},
 {id:'happy_lax',name:['Âm y cuối từ','Unstressed final y'],pattern:/\b(?:happy|city|really|pretty|mentality|ability|family|easy)\b/gi,heard:'happy → /ˈhæpɪ/ or /ˈhæpi/ (varies)',why:['Âm nguyên âm ở đuôi -y có thể khác nhau giữa các giọng. Nghe riêng phần cuối của từ.','The vowel at the end of -y words varies across accents. Listen to the final syllable.'],examples:['Have a happy birthday.','It was really easy.']}
];
const stop = new Set('a an the and or to of in on at is are was were be been it its i you he she we they for as so but do did does have has had this that those these with from by not can will would could should just very really'.split(' '));
const norm = s => String(s??'').normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/[^\p{L}\p{N}']/gu,'').trim();
function words(text) { return [...text.matchAll(/[A-Za-z]+(?:['’][A-Za-z]+)*/g)].map(m=>({word:m[0],index:m.index})); }
function focusFor(text) {
 return rules.map(r=>({rule:r.id,word:[...text.matchAll(r.pattern)][0]?.[0]})).filter(f=>f.word)
  .sort((a,b)=> (a.rule==='weak_forms')-(b.rule==='weak_forms') || (a.rule==='linking')-(b.rule==='linking')).slice(0,3);
}
function makeBlanks(text,focus=[]) {
 const tokens=words(text), targets=new Set(focus.flatMap(f=>words(f.word).map(x=>norm(x.word))));
 const candidates=tokens.map((w,i)=>({...w,i,score:(targets.has(norm(w.word))?10:0)+(stop.has(norm(w.word))?0:3)+Math.min(w.word.length,9)/10}));
 const n=Math.min(3,Math.max(1,Math.floor(tokens.length/4)));
 return candidates.sort((a,b)=>b.score-a.score||a.i-b.i).slice(0,n).sort((a,b)=>a.index-b.index);
}
function makeLesson(data) {
 const grouped=new Map();
 for(const s of data.segments||[]) {
  if(typeof s.text!=='string'||!Number.isFinite(s.start)||!Number.isFinite(s.end)||s.start<0||s.end<=s.start||s.start<(data.clip_start??0)||s.end>(data.clip_end??Infinity)) continue;
  const key=s.start+':'+s.end;
  if(!grouped.has(key)) grouped.set(key,{id:key,start:s.start,end:s.end,text:[],ids:[]});
  const group=grouped.get(key);group.text.push(s.text.trim());group.ids.push(String(s.id));
 }
 const translations=new Map((data.analysis?.segment_translations||[]).map(x=>[String(x.id),x.translation]));
 const all=[...grouped.values()].sort((a,b)=>a.start-b.start||a.end-b.end).map(g=>{
  const text=g.text.join(' ').trim(),focus=focusFor(text);
  return {...g,text,focus,blanks:makeBlanks(text,focus),translation:g.ids.map(id=>translations.get(id)).filter(Boolean).join(' ')};
 }).filter(c=>c.blanks.length&&words(c.text).length>=3);
 // Never invent word timestamps from sentence-split captions; prefer shorter complete source cues.
 const short=all.filter(c=>c.end-c.start<=18);
 const pool=short.length?short:all;
 const clips=pool.length<=8?pool:Array.from({length:8},(_,i)=>pool[Math.round(i*(pool.length-1)/7)]);
 return {schema_version:1,id:data.youtube_id+':'+data.clip_start+':'+data.clip_end,clips,all};
}
if(typeof module==='object'&&module.exports){module.exports={makeLesson,makeBlanks,norm,focusFor,rules};return;}
let activeCleanup;
const storageKey='speaky.listening.review.v1';
function getReview(){try{const parsed=JSON.parse(localStorage.getItem(storageKey)||'{}');return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)?parsed:{}}catch{return {}}}
function review(rule,correct){
 const state=getReview(),old=state[rule]||{level:-1,attempts:0,correct:0};
 const level=correct?Math.min(3,Math.max(0,Number(old.level??-1)+1)):0;
 state[rule]={level,attempts:old.attempts+1,correct:old.correct+Number(correct),due:Date.now()+[1,3,7,14][level]*86400000};
 try{localStorage.setItem(storageKey,JSON.stringify(state))}catch{}
}
function mount(host,data,language,media){
 if(activeCleanup)activeCleanup();
 const vi=language==='vi',t=(v,e)=>vi?v:e, lesson=makeLesson(data);
 const E=(tag,txt,cls)=>{const x=document.createElement(tag);if(txt!=null)x.textContent=txt;if(cls)x.className=cls;return x};
 const B=(label,fn,cls)=>{const b=E('button',label,cls);b.type='button';b.onclick=fn;return b};
 const fmt=n=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0');
 const root=E('section',null,'ll-root');host.append(root);
 if(!lesson.clips.length){root.append(E('p',t('Không đủ phụ đề có mốc thời gian để tạo luyện nghe.','Not enough timed captions to create a listening exercise.')));return}
 let index=0,stage=0,blindPlays=0,decodePlays=0,attempts=[],idea='',answers=[],transfer=null,transferAnswer='',transferResult=null,disposed=false,ready=false,player=null,playing=null,clipTimer=null,recorder=null,stream=null,requesting=false,records=[],loadId=0,run=0,voiceRun=0,speaking=false,rate=1;
 const frame=media?.frame;
 const steps=[t('Nghe mù','Listen'),t('Điền từ','Dictation'),t('So sánh','Reveal'),t('Giải mã','Decode'),t('Nhại lại','Shadow'),t('Nghe mới','Transfer')];
 const heading=E('div',null,'ll-heading'),counter=E('span',null,'ll-counter'),progress=E('div',null,'ll-progress');
 heading.append(E('h3','Listening Lab'),counter);
 const playback=E('div',null,'ll-playback');
 playback.append(E('p',t('Sử dụng video gốc phía trên.','Uses the original video player above.'),'ll-status'));
 const controls=E('div',null,'ll-controls'),playBtn=B('▶',()=>playCurrent(),'primary'),pauseBtn=B(t('Tạm dừng','Pause'),pause),speed=E('select');
 speed.setAttribute('aria-label',t('Tốc độ phát','Playback speed'));
 for(const n of [1,.75]){const option=E('option',n+'×');option.value=n;speed.append(option)}
 speed.onchange=()=>{rate=Number(speed.value);if(ready)applyRate()};
 const status=E('p',t('Đang tải trình phát YouTube…','Loading YouTube player…'),'ll-status');status.setAttribute('role','status');
 controls.append(playBtn,pauseBtn,speed);playback.append(controls,status);
 const body=E('div',null,'ll-stage'),nav=E('div',null,'ll-nav'),foot=E('details',null,'ll-review');
 root.append(heading,progress,playback,body,nav,foot);
 const current=()=>lesson.clips[index];
 function setStatus(s){status.textContent=s}
 function updateControls(){
  const noTransfer=stage===5&&(!transfer||transfer.kind!=='source');
  playBtn.disabled=!ready||disposed||requesting||recorder?.state==='recording'||noTransfer||(stage===0&&blindPlays>=2);
  pauseBtn.disabled=!ready;speed.disabled=!ready||stage===0||stage>=4;speed.value=String(rate);
  playBtn.textContent=stage===0?t('▶ Nghe ('+blindPlays+'/2)','▶ Listen ('+blindPlays+'/2)'):stage===3?t('▶ Nghe lại ('+decodePlays+'/3)','▶ Replay ('+decodePlays+'/3)'):t('▶ Phát đoạn','▶ Play clip');

 }
 function pause(){
  playing=null;clearInterval(clipTimer);clipTimer=null;try{if(ready)player.pause()}catch{}
 }
 function cue(c){
  if(!ready||!c)return;try{player.cue(c.start,c.end);}catch{setStatus(t('Không thể tải đoạn.','Unable to cue clip.'))}
 }
 function playCurrent(){
  if(!ready||disposed||playBtn.disabled||requesting||recorder?.state==='recording')return;
  const c=stage===5?transfer?.clip:current();if(!c)return;
  pause();const token=++loadId;playing={c,token,started:false};
  try{setStatus(t('Đang phát đoạn đã chọn…','Playing selected clip…'));player.play(c.start,c.end,false);}
  catch(e){playing=null;setStatus(t('Không phát được video.','Video playback failed.'));return}
  clipTimer=setInterval(()=>{
   if(!playing||playing.token!==token||disposed){clearInterval(clipTimer);clipTimer=null;return}
   try{if(player.position()>=c.end-.04){pause();setStatus(t('Đã hết đoạn.','End of clip.'))}}catch{}
  },100);
 }
 function getTransfer(){
  const c=current(),target=c.focus[0];if(!target)return null;
  const rule=rules.find(r=>r.id===target.rule);if(!rule)return null;
  // Prefer a genuinely different source cue, avoiding previously seen transcript.
  const source=lesson.all.find(x=>x.id!==c.id&&x.start>=c.end&&x.text!==c.text&&x.end-x.start<=18&&x.focus.some(f=>f.rule===rule.id)&&!lesson.clips.slice(0,index+1).some(y=>y.id===x.id));
  if(source){const f=source.focus.find(x=>x.rule===rule.id),word=words(f.word).at(-1)?.word;const blank=words(source.text).find(w=>norm(w.word)===norm(word));if(blank)return {kind:'source',clip:source,rule,blank};}
  const text=rule.examples[index%rule.examples.length],candidate=[...text.matchAll(rule.pattern)][0]?.[0]||text;
  const word=words(candidate).at(-1)?.word,blank=words(text).find(w=>norm(w.word)===norm(word));
  return blank?{kind:'synthetic',text,rule,blank}:null;
 }
 function clearRecording(){
  run++;requesting=false;if(recorder?.state!=='inactive'&&recorder)try{recorder.stop()}catch{};if(stream)stream.getTracks().forEach(track=>track.stop());stream=null;recorder=null;
  for(const record of records)URL.revokeObjectURL(record);records=[];
 }
 function stopVoice(){voiceRun++;speaking=false;try{window.speechSynthesis?.cancel()}catch{}}
 function resetClip(){
  clearRecording();stopVoice();pause();stage=0;blindPlays=decodePlays=0;idea='';answers=current().blanks.map(()=> '');attempts=[];transfer=null;transferAnswer='';transferResult=null;rate=1;if(ready)cue(current());draw();
 }
 function setStage(n){if(n<0||n>5)return;if(recorder&&recorder.state!=='inactive')return;pause();stopVoice();stage=n;rate=1;
  if(stage===5){transfer??=getTransfer();if(transfer?.kind==='source')cue(transfer.clip);}
  else if(ready)cue(current());draw();
 }
 function fill(text,blanks,values,onInput,reveal=false){
  const p=E('div',null,'ll-sentence');let at=0;
  blanks.forEach((b,i)=>{p.append(document.createTextNode(text.slice(at,b.index)));if(reveal){const span=E('mark',b.word,norm(values[i])===norm(b.word)?'ll-correct':'ll-wrong');p.append(span);}else{const field=E('input');field.type='text';field.autocomplete='off';field.spellcheck=false;field.placeholder='…';field.value=values[i]||'';field.setAttribute('aria-label',t('Từ còn thiếu ','Missing word ')+(i+1));field.oninput=()=>onInput(i,field.value);p.append(field);}at=b.index+b.word.length;});p.append(document.createTextNode(text.slice(at)));return p;
 }
 function drawReview(){
  const open=foot.open,state=getReview();foot.replaceChildren(E('summary',t('Sound Pattern Library · Ôn tập','Sound Pattern Library · Review')));
  const grid=E('div',null,'ll-rule-list'),due=Object.values(state).filter(r=>r.due<=Date.now()).length;
  foot.append(E('p',t(due+' quy luật đến hạn · dữ liệu lưu trên trình duyệt này.',due+' patterns due · saved in this browser.')));
  for(const rule of rules){
   const r=state[rule.id],card=E('article',null,'ll-rule');card.append(E('strong',rule.name[vi?0:1]),E('p',rule.why[vi?0:1]),E('p',rule.heard));
   if(r){card.append(E('small',r.correct+'/'+r.attempts+' · '+t('Ôn ngày ','Review ')+new Date(r.due).toLocaleDateString(language)));}
   grid.append(card);
  }
  foot.append(grid);foot.open=open;
 }
 async function record(){
  if(requesting||recorder?.state==='recording'||records.length>=3)return;
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){setStatus(t('Trình duyệt chưa hỗ trợ thu âm trên trang này.','Recording requires a supported browser and secure page.'));return}
  pause();const generation=run;requesting=true;draw();
  try{
   const captured=await navigator.mediaDevices.getUserMedia({audio:true});
   if(disposed||stage!==4||generation!==run){captured.getTracks().forEach(x=>x.stop());return}
   stream=captured;recorder=new MediaRecorder(stream);const parts=[];
   recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
   recorder.onstop=()=>{
    captured.getTracks().forEach(x=>x.stop());if(disposed||generation!==run)return;
    if(parts.length)records.push(URL.createObjectURL(new Blob(parts,{type:recorder.mimeType||parts[0].type})));
    recorder=null;stream=null;draw();};
   recorder.start();setStatus(t('Đang thu âm trên thiết bị…','Recording locally…'));
  }catch(e){if(stream)stream.getTracks().forEach(x=>x.stop());stream=null;recorder=null;setStatus(t('Không thể truy cập micro. Kiểm tra quyền của trình duyệt.','Microphone unavailable. Check browser permissions.'))}
  finally{if(generation===run){requesting=false;draw()}}
 }
 function speakTransfer(){
  if(!transfer||transfer.kind!=='synthetic'||!window.speechSynthesis||!window.SpeechSynthesisUtterance){setStatus(t('Thiết bị không hỗ trợ giọng tổng hợp.','Synthetic speech is unavailable.'));return}
  pause();stopVoice();const generation=voiceRun;speaking=true;const u=new SpeechSynthesisUtterance(transfer.text);u.lang='en-GB';u.rate=1;
  u.onend=()=>{if(!disposed&&generation===voiceRun){speaking=false;setStatus(t('Đã phát câu luyện tập.','Practice sentence played.'))}};u.onerror=()=>{if(!disposed&&generation===voiceRun){speaking=false;setStatus(t('Không phát được giọng tổng hợp.','Synthetic speech playback failed.'))}};window.speechSynthesis.speak(u);setStatus(t('Giọng tổng hợp, không phải giọng người nói gốc.','Synthetic voice, not the original speaker.'));
 }
 function draw(){
  if(disposed)return;const c=current();counter.textContent=t('Đoạn ','Clip ')+(index+1)+' / '+lesson.clips.length+' · '+fmt(c.start)+'–'+fmt(c.end);
  progress.replaceChildren();steps.forEach((name,i)=>{const item=E('span',name,i===stage?'current':i<stage?'done':'');if(i===stage)item.setAttribute('aria-current','step');progress.append(item)});
  body.replaceChildren(E('h4',steps[stage]));nav.replaceChildren();
  if(stage===0){
   body.append(E('p',t('Nghe tối đa 2 lượt bằng nút Speaky. Không hiện transcript của Speaky; phụ đề có sẵn trong hình video vẫn có thể xuất hiện.','Listen up to twice with the Speaky button. Speaky hides its transcript; captions embedded in the video may still appear.')));
   const field=E('textarea');field.rows=3;field.placeholder=t('Ghi lại ý chính bạn nghe được…','Write the main idea you heard…');field.value=idea;field.oninput=()=>idea=field.value;body.append(field);
  }else if(stage===1){
   body.append(E('p',t('Nghe lại ở 1× hoặc 0.75× và điền các từ còn thiếu.','Listen at 1× or 0.75× and fill the gaps.')),fill(c.text,c.blanks,answers,(i,v)=>answers[i]=v));
  }else if(stage===2){
   const count=c.blanks.filter((b,i)=>norm(b.word)===norm(answers[i])).length;
   body.append(E('p',count+'/'+c.blanks.length+' '+t('từ đúng','words correct'),'ll-score'),fill(c.text,c.blanks,answers,()=>{},true));
   c.blanks.forEach((b,i)=>body.append(E('p',(answers[i]||'—')+' → '+b.word,norm(answers[i])===norm(b.word)?'ll-correct':'ll-wrong')));
   if(idea)body.append(E('p',t('Ý bạn ghi: ','Your main idea: ')+idea));if(c.translation)body.append(E('p',c.translation,'ll-translation'));
  }else if(stage===3){
   body.append(E('p',t('Gợi ý dựa trên chữ, chưa xác minh bằng audio. Nghe lại đoạn 3 lần và tự đối chiếu. Không có timestamp từng từ nên phát cả đoạn.','Text-based hypotheses, not verified acoustic findings. Replay the cue three times and compare by ear. Word timestamps are unavailable.')));
   if(!c.focus.length)body.append(E('p',t('Chưa tìm được quy luật phù hợp. Tập trung vào trọng âm và nhịp câu.','No matching pattern. Focus on sentence stress and rhythm.')));
   for(const f of c.focus){const rule=rules.find(r=>r.id===f.rule),card=E('article',null,'ll-rule');card.append(E('small',rule.name[vi?0:1]),E('strong',f.word),E('small',t('Ví dụ quy luật · chưa xác minh','Rule example · unverified')),E('p',rule.heard,'ll-heard'),E('p',rule.why[vi?0:1]));body.append(card);}
  }else if(stage===4){
   body.append(E('p',t('Nghe bản gốc → thu âm → nghe lại. Tối đa 3 bản; không chấm điểm AI.','Listen to the original → record → compare. Up to three recordings; no AI score.')));
   const row=E('div',null,'ll-controls');
   const rec=B(requesting?t('Đang xin quyền…','Waiting for permission…'):t('● Thu âm','● Record'),record,'primary');
   rec.disabled=requesting||!!recorder||records.length>=3;const stop=B(t('■ Dừng thu','■ Stop recording'),()=>{if(recorder?.state==='recording')recorder.stop()});stop.disabled=!recorder||recorder.state!=='recording';row.append(rec,stop);body.append(row);
   for(const [i,src] of records.entries()){const a=E('audio');a.src=src;a.controls=true;a.onplay=()=>pause();body.append(E('small',t('Bản thu ','Recording ')+(i+1)),a);}
  }else{
   if(!transfer){body.append(E('p',t('Không đủ dữ liệu để tạo câu mới cho đoạn này.','No suitable transfer example for this cue.')));}
   else{
    body.append(E('p',transfer.rule.name[vi?0:1]),E('p',transfer.kind==='source'?t('Nghe một đoạn khác của video và điền từ dựa trên ngữ cảnh.','Listen to a different source cue and fill the contextual gap.'):t('Không có đoạn khác phù hợp. Câu mới dùng giọng đọc tổng hợp; không đảm bảo có biến âm của giọng gốc.','No suitable source cue. A synthetic voice reads a new sentence; it may not reproduce the original accent pattern.')));
    if(transfer.kind==='synthetic')body.append(B(t('▶ Nghe câu mới','▶ Hear new sentence'),speakTransfer,'primary'));
    const txt=transfer.kind==='source'?transfer.clip.text:transfer.text;
    if(transferResult===null){body.append(fill(txt,[transfer.blank],[transferAnswer],(_,v)=>transferAnswer=v));const check=B(t('Kiểm tra','Check'),()=>{if(!transferAnswer.trim())return;transferResult=norm(transferAnswer)===norm(transfer.blank.word);review(transfer.rule.id,transferResult);draw()});body.append(check);}
    else body.append(E('p',transferResult?t('Đúng!','Correct!'):t('Chưa đúng.','Not quite.'),transferResult?'ll-correct':'ll-wrong'),fill(txt,[transfer.blank],[transferAnswer],()=>{},true),E('p',t('Đáp án: ','Answer: ')+transfer.blank.word));
   }
  }
  if(stage===0&&index>0)nav.append(B(t('‹ Đoạn trước','‹ Previous clip'),()=>{index--;resetClip()}));
  if(stage<5){const next=B(t('Tiếp tục','Continue')+' ›',()=>{setStage(stage+1)},'primary');next.disabled=requesting||!!recorder;nav.append(next)}
  else{const next=B(index+1<lesson.clips.length?t('Đoạn tiếp theo ›','Next clip ›'):t('Luyện lại từ đầu','Restart lesson'),()=>{index=(index+1)%lesson.clips.length;resetClip()},'primary');nav.append(next)}
  updateControls();drawReview();
 }
 answers=current().blanks.map(()=> '');draw();
 function applyRate(){
  try{
   if(player.setRate(rate)===false){
    rate=1;player.setRate(1);updateControls();
    setStatus(t('Video không hỗ trợ tốc độ 0.75×. Đang dùng 1×.','This video does not support 0.75×. Using 1×.'));
   }
  }catch{}
 }
 function stateChange(state){
  if(disposed)return;
  if(state===1&&playing&&!playing.started){
   playing.started=true;if(stage===0)blindPlays++;if(stage===3)decodePlays++;applyRate();updateControls();
  }
  if(state===0&&playing){pause();setStatus(t('Đã hết đoạn.','End of clip.'));}
 }
 function onError(){if(disposed)return;pause();setStatus(t('Video không phát được trong trình nhúng YouTube.','The video is unavailable for embedded playback.'))}
 if(frame&&media.connect){
  frame.addEventListener('spokey-player-error',onError);
  media.connect(frame).then(controller=>{
   if(disposed||!root.isConnected||!frame.isConnected)return;
   player=controller;ready=true;player.watch(null);player.watchState(stateChange);pause();
   cue(stage===5&&transfer?.kind==='source'?transfer.clip:current());setStatus(t('Sẵn sàng.','Ready.'));updateControls();
  }).catch(error=>{if(!disposed)setStatus(error.message)});
 }else{setStatus(t('Không tìm thấy trình phát video.','Video player not found.'));}
 const observer=new MutationObserver(()=>{if(!root.isConnected)cleanup()});observer.observe(document.body,{childList:true,subtree:true});
 function cleanup(){if(disposed)return;disposed=true;observer.disconnect();pause();clearRecording();stopVoice();if(frame)frame.removeEventListener('spokey-player-error',onError);try{player?.watchState(null);player?.setRate(1)}catch{};if(activeCleanup===cleanup)activeCleanup=null;}
 activeCleanup=cleanup;
}
window.SpeakyListeningLab={mount,dispose:()=>activeCleanup?.()};
})();
