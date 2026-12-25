/* Speaky Listening Lab — one caption-based dictation exercise at a time. */
(() => {
'use strict';
const stop=new Set(("a an the and or but so to of in on at for with from by as into onto through over under out up off down away about than then this that these those there here what which who whose when where why how how's i me my mine you your yours he him his she her hers it its we us our ours they them their theirs is am are was were be been being do does did doing done have has had having can could will would shall should may might must not no yes yeah okay ok well uh um just really very quite too also even only still again lot much many some any all each every both either neither more most such own same if because while although though until since before after now already ever never gonna wanna gotta ain't isn't aren't wasn't weren't don't doesn't didn't won't wouldn't can't couldn't shouldn't haven't hasn't hadn't i'm you're he's she's it's we're they're i've you've we've they've i'll you'll he'll she'll we'll they'll i'd you'd he'd she'd we'd they'd").split(/\s+/));
/* Caption annotations are not spoken words. Handle multiple provider formats. */
const soundLabels='music|background music|instrumental music|applause|laughter|laughs?|cheering|cheers|clapping|noise|silence|inaudible|crosstalk|audience laughter|crowd noise|sound effects?|sfx|sighs?|coughs?|breathing';
const markerPattern=new RegExp('(?:\\[|\\(|【|〈)\\s*(?:'+soundLabels+')(?:\\s+(?:playing|continues|fades|in background))?\\s*(?:\\]|\\)|】|〉)','gi');
const standaloneMarker=new RegExp('^\\s*(?:'+soundLabels+')(?:\\s+(?:playing|continues|fades|in background))?\\s*[.!]?\\s*$','i');
const blockedSoundWords=new Set('music applause laughter laugh laughs cheering cheers clapping noise silence inaudible crosstalk sfx sigh sighs cough coughs breathing instrumental'.split(' '));
function stripNonSpeech(value){
 return String(value??'').normalize('NFKC')
  .replace(/&(?:#0*91|#x0*5b|lbrack|lsqb);/gi,'[').replace(/&(?:#0*93|#x0*5d|rbrack|rsqb);/gi,']')
  .replace(/&(?:#0*40|#x0*28|lpar);/gi,'(').replace(/&(?:#0*41|#x0*29|rpar);/gi,')')
  .replace(/<\/?(?:i|b|u|c|font)(?:\s+[^>]*?)?>/gi,' ')
  .replace(/(?:\[|\(|【)\s*SPEAKER[ _-]*\d+\s*(?:\]|\)|】)|^\s*SPEAKER[ _-]*\d+\s*:\s*/gim,' ')
  .replace(markerPattern,' ').replace(/[♪♫♬♩]+/g,' ')
  .replace(/(?:&gt;){2,}|>{2,}/gi,' ')
  .split(/\r?\n/).filter(line=>!standaloneMarker.test(line)).join(' ')
  .replace(/\s+/g,' ').trim();
}
const norm=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/[‐‑–—]/g,'-').trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu,'');
function tokens(text){
 return [...String(text).matchAll(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)].map(m=>({word:m[0],index:m.index}));
}
function makeBlanks(text,vocabulary=[]){
 const list=tokens(text),normalized=list.map(w=>norm(w.word)),emphasis=new Set();
 // Existing, source-grounded vocabulary phrases raise the priority of their content words.
 for(const v of Array.isArray(vocabulary)?vocabulary:[]){
  if(typeof v?.phrase!=='string')continue;
  const phrase=tokens(v.phrase).map(x=>norm(x.word));
  if(!phrase.length||phrase.length>list.length)continue;
  for(let i=0;i<=list.length-phrase.length;i++){
   if(phrase.every((word,j)=>word===normalized[i+j])){
    for(let j=0;j<phrase.length;j++)emphasis.add(i+j);
   }
  }
 }
 const candidates=list.map((w,i)=>({...w,i,n:normalized[i]})).filter(w=>w.n&&!stop.has(w.n)&&!blockedSoundWords.has(w.n)&&!(w.n==='mean'&&normalized[w.i-1]==='i')&&(/[\p{L}]/u.test(w.n)?w.n.length>=2:/^\d+$/.test(w.n)));
 const n=Math.min(candidates.length,list.length>=17?4:list.length>=10?3:list.length>=5?2:1);
 const chosen=[];
 // Prefer meaningful, reasonably distinctive words; don't blank the same term twice if avoidable.
 while(chosen.length<n){
  let best=null,score=-Infinity;
  for(const w of candidates){
   if(chosen.some(x=>x.i===w.i))continue;
   const repeat=chosen.some(x=>x.n===w.n)?18:0;
   const adjacent=chosen.some(x=>Math.abs(x.i-w.i)===1)?2:0;
   const rank=(emphasis.has(w.i)?30:0)+Math.min(w.n.length,12)+( /(?:ed|ing|tion|ment|ity|ness|able|ive|ous|ly)$/.test(w.n)?1.5:0)-repeat-adjacent;
   if(rank>score){score=rank;best=w;}
  }
  if(!best)break;
  chosen.push(best);
 }
 return chosen.sort((a,b)=>a.index-b.index).map(({word,index})=>({word,index}));
}
/* Split by real sentence punctuation, never by overlapping caption durations.
   Word positions inside a single timed cue are estimates, not word-level alignment. */
const danglingWords=new Set(('to and or but because if when while that which who whose where of for from with into at by in on about than as the a an my your his her our their its this these those is are was were be been being have has had will would should could can may might must do does did am').split(' '));
function dangling(text){
 const w=tokens(text).map(x=>norm(x.word));
 return !w.length||danglingWords.has(w.at(-1))||/(?:\bat least|\bI mean|\bkind of|\bsort of|\bgoing to|\btrying to)\s*[.,;:…!?]*$/i.test(text);
}
function sentenceRanges(text){
 const ranges=[];let start=0;
 // Recognise punctuation followed by whitespace/end, including quoted sentences.
 // Do not split decimals, common title abbreviations or a dangling false period.
 for(const m of text.matchAll(/[.!?]+["'”’)\]]*(?=\s|$)|…+["'”’)\]]*(?=\s|$)/g)){
  const end=m.index+m[0].length,part=text.slice(start,end).trim(),rest=text.slice(end).trimStart();
  if(!tokens(part).length)continue;
  if(rest&&/(?:\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|e\.g|i\.e|U\.S)\.|\b[A-Z]\.)$/i.test(part)&&m[0][0]==='.')continue;
  if(rest&&dangling(part)&&/^[a-z]/.test(rest)&&m[0][0]==='.')continue;
  ranges.push({start,end,terminal:true});start=end;
 }
 if(tokens(text.slice(start)).length)ranges.push({start,end:text.length,terminal:false});
 return ranges;
}
function captionSentences(data){
 const min=Number.isFinite(data.clip_start)?data.clip_start:0,max=Number.isFinite(data.clip_end)?data.clip_end:Infinity;
 const valid=[],unclear=[];
 for(const s of Array.isArray(data.segments)?data.segments:[]){
  if(typeof s?.text!=='string'||!Number.isFinite(s.start)||!Number.isFinite(s.end)||s.start<min||s.end>max||s.start<0||s.end<=s.start)continue;
  const text=stripNonSpeech(s.text);
  if(s.uncertain===true)unclear.push({start:s.start,end:s.end});
  if(text&&tokens(text).length)valid.push({start:s.start,end:s.end,text,uncertain:s.uncertain===true});
 }
 valid.sort((a,b)=>a.start-b.start||a.end-b.end);
 const groups=[];
 for(const cue of valid){
  const g=groups.at(-1);
  if(g&&g.start===cue.start){
   g.end=Math.max(g.end,cue.end);g.uncertain=g.uncertain||cue.uncertain;
   if(!g.texts.includes(cue.text))g.texts.push(cue.text);
  }else groups.push({start:cue.start,end:cue.end,texts:[cue.text],uncertain:cue.uncertain});
 }
 // Speech captions may overlap on display even though their words follow one another.
 // Clamp the display duration at the next start; divide an internal cue by its word count.
 // Keep the same deterministic mapping in main.py so explanation requests are validated.
 let transcript='';const words=[],boundaries=[];
 groups.forEach((cue,i)=>{
  const text=cue.texts.join(' '),list=tokens(text),end=Math.min(cue.end,groups[i+1]?.start??Infinity);
  if(transcript)transcript+=' ';
  const offset=transcript.length;transcript+=text;
  list.forEach((word,j)=>words.push({index:offset+word.index,start:cue.start+(end-cue.start)*j/list.length,end:cue.start+(end-cue.start)*(j+1)/list.length,group:i,first:j===0,last:j===list.length-1,clamped:end<cue.end,uncertain:cue.uncertain}));
  boundaries.push({index:transcript.length,gap:(groups[i+1]?.start??end)-end});
 });
 const ranges=sentenceRanges(transcript),sentences=[];
 // Unpunctuated captions sometimes contain the rest of a video as a single fragment.
 // Only in this fallback, choose a cue boundary after a pause or a reasonable number
 // of words, avoiding unfinished connectors. Complete punctuated sentences stay whole.
 const units=[];
 for(const r of ranges){
  if(r.terminal){units.push(r);continue;}
  let start=r.start;
  for(const b of boundaries){
   if(b.index<=start||b.index>=r.end)continue;
   const part=transcript.slice(start,b.index),count=tokens(part).length;
   if(!dangling(part)&&((count>=12&&b.gap>=.7)||count>=32)){
    units.push({start,end:b.index});start=b.index;
   }
  }
  if(start<r.end)units.push({start,end:r.end});
 }
 for(const unit of units){
  const inside=words.filter(w=>w.index>=unit.start&&w.index<unit.end);
  if(!inside.length)continue;
  const text=transcript.slice(unit.start,unit.end).trim();
  const first=inside[0],last=inside.at(-1);
  if(last.end<=first.start)continue;
  sentences.push({start:first.start,end:last.end,text,complete:unit.terminal===true,
   uncertain:inside.some(w=>w.uncertain)||unclear.some(u=>u.start<last.end&&u.end>first.start),
   estimated:data.transcript_timing_estimated===true||!first.first||!last.last||inside.some(w=>w.clamped)});
 }
 return sentences;
}
function makeLesson(data){
 const clips=[];
 for(const sentence of captionSentences(data)){
  if(sentence.uncertain)continue;
  const blanks=makeBlanks(sentence.text,data.analysis?.vocabulary);
  if(blanks.length)clips.push({id:'sentence-'+(clips.length+1),...sentence,blanks});
 }
 return {clips};
}
/* Find an exact excerpt in the stored subtitle sentences. Never use model examples. */
function findOriginalSentence(phrase,sentences){
 const target=tokens(phrase).map(w=>norm(w.word));
 if(!target.length)return null;
 for(const sentence of Array.isArray(sentences)?sentences:[]){
  const list=tokens(sentence.text),normalized=list.map(w=>norm(w.word));
  for(let i=0;i+target.length<=list.length;i++){
   if(!target.every((word,j)=>word===normalized[i+j]))continue;
   const last=list[i+target.length-1];
   return {...sentence,matchStart:list[i].index,matchEnd:last.index+last.word.length};
  }
 }
 return null;
}
if(typeof module==='object'&&module.exports){module.exports={makeLesson,makeBlanks,norm,stripNonSpeech,dangling,captionSentences,findOriginalSentence};return;}
let activeCleanup;
function mount(host,data,language,media){
 activeCleanup?.();
 const vi=language==='vi',t=(v,e)=>vi?v:e;
 const E=(tag,txt,cls)=>{const el=document.createElement(tag);if(txt!=null)el.textContent=txt;if(cls)el.className=cls;return el};
 const B=(label,action,cls)=>{const b=E('button',label,cls);b.type='button';b.onclick=action;return b};
 const {clips}=makeLesson(data),root=E('section',null,'ll-root');host.append(root);
 if(!clips.length){root.append(E('p',t('Không có phụ đề tiếng Anh phù hợp để tạo bài điền từ.','No suitable English captions to create a dictation exercise.')));return}
 const frame=media?.frame,video=frame?.parentElement,workspace=document.getElementById('workspace');
 const resultTitle=host.parentElement?.querySelector('.result-heading h2'),oldTitle=resultTitle?.textContent;
 if(resultTitle)resultTitle.textContent='Listening Lab';
 // CSS reflows the original iframe into the left column. Do not move or recreate it.
 if(workspace&&video)workspace.classList.add('ll-layout');
 let index=0,player=null,ready=false,disposed=false,playing=false,rate=1,fields=[],hints=[];
 const attempts=clips.map(c=>({answers:c.blanks.map(()=>''),checked:false,explanation:null,explanationOpen:false}));
 const header=E('div',null,'ll-head'),counter=E('h3'),instruction=E('p',t('Nghe và điền những từ còn thiếu.','Listen and fill in the missing words.'));
 const timingNote=E('small',null,'ll-timing-note');timingNote.hidden=true;
 header.append(counter,instruction,timingNote);
 const sentence=E('div',null,'ll-sentence');
 sentence.tabIndex=0;sentence.setAttribute('aria-label',t('Nội dung câu','Sentence content'));
 const feedback=E('p',null,'ll-feedback');feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');
 const gradeRow=E('div',null,'ll-grade-row');
 const why=B(t('Vì sao sai?','Why was I wrong?'),toggleExplanation,'ll-why');
 why.hidden=true;why.setAttribute('aria-expanded','false');why.title=t('AI phân tích lỗi nghe; có thể sử dụng một lượt AI.','AI analyses incorrect answers; this may use one AI request.');

 const explanationPanel=E('section',null,'ll-explanation');explanationPanel.hidden=true;explanationPanel.setAttribute('aria-live','polite');
 const nav=E('div',null,'ll-nav'),prev=B(t('Trước','Previous'),()=>change(-1),'ll-prev'),check=B(t('Kiểm tra','Check'),grade,'primary ll-check'),next=B(t('Tiếp theo','Next'),()=>change(1),'ll-next');
 const gradeActions=E('div',null,'ll-grade-actions');gradeActions.append(why,check);gradeRow.append(feedback,gradeActions);
 const playerActions=E('div',null,'ll-nav-player');
 root.append(header,sentence,gradeRow,nav);
 // Explanations are a separate row beneath both columns rather than extending the exercise.
 if(workspace&&video&&host.parentElement){
  explanationPanel.classList.add('ll-explanation-wide');
  host.parentElement.append(explanationPanel);
 }else root.append(explanationPanel);
 const transport=E('div',null,'ll-transport'),bar=E('div',null,'ll-controls'),status=E('p',null,'ll-player-status');status.setAttribute('role','status');
 const play=B('▶',togglePlay,'ll-play');
 const replay=B('↻',()=>playClip(true),'ll-replay');replay.title=t('Nghe lại câu','Replay sentence');replay.setAttribute('aria-label',replay.title);
 const speedGroup=E('div',null,'ll-speeds');
 const speeds=[.75,1].map(n=>{const b=B(n+'×',()=>setSpeed(n));b.setAttribute('aria-label',t('Tốc độ ','Speed ')+n+'×');speedGroup.append(b);return {rate:n,button:b}});
 playerActions.append(play,replay);nav.append(prev,playerActions,next);
 bar.append(speedGroup);transport.append(bar,status);
 if(video)video.append(transport);else root.append(transport);
 function setStatus(msg=''){status.textContent=msg;status.hidden=!msg;}
 function updatePlayer(){
  play.textContent=playing?'Ⅱ':'▶';
  play.title=playing?t('Tạm dừng','Pause'):t('Phát câu','Play sentence');
  play.setAttribute('aria-label',play.title);
  play.disabled=replay.disabled=!ready;
  for(const s of speeds){s.button.disabled=!ready;s.button.setAttribute('aria-pressed',String(s.rate===rate))}
 }
 function applyRate(){
  if(!ready)return;
  try{
   if(player.setRate(rate)===false){rate=1;player.setRate(1);setStatus(t('Video này chỉ hỗ trợ tốc độ 1× trong bài tập.','This video does not support 0.75× here. Using 1×.'))}
  }catch{}
  updatePlayer();
 }
 function setSpeed(value){rate=value;setStatus();applyRate()}
 function togglePlay(){if(!ready||disposed)return;if(playing){player.pause(true);playing=false;updatePlayer()}else playClip(false)}
 function playClip(restart){
  if(!ready||disposed)return;
  const c=clips[index];
  setStatus();
  try{
   if(restart||typeof player.resume!=='function')player.play(c.start,c.end,false,true);
   else player.resume(c.start,c.end,true);
  }catch{setStatus(t('Không thể phát đoạn video.','Could not play the clip.'))}
 }
 function cueCurrent(){
  if(!ready||disposed)return;
  const c=clips[index];playing=false;
  try{player.pause();player.cue(c.start,c.end,true);}catch{setStatus(t('Không thể tải đoạn video.','Could not cue the clip.'))}
  updatePlayer();
 }
 function updateGrade(){
  const c=clips[index],attempt=attempts[index];
  let correct=0;
  fields.forEach((field,i)=>{
   const right=norm(attempt.answers[i])===norm(c.blanks[i].word);
   if(right)correct++;
   field.classList.toggle('ll-correct',attempt.checked&&right);
   field.classList.toggle('ll-wrong',attempt.checked&&!right);
   const reveal=attempt.checked&&!right;
   field.setAttribute('aria-invalid',String(reveal));
   const hint=hints[i];
   hint.hidden=!reveal;
   hint.textContent=reveal?t('Đúng: ','Correct: ')+c.blanks[i].word:'';
   field.setAttribute('aria-describedby',reveal?hint.id:'');
  });
  feedback.textContent=attempt.checked?t(correct+'/'+c.blanks.length+' từ đúng',correct+'/'+c.blanks.length+' correct'):'';
  feedback.classList.toggle('ll-all-correct',attempt.checked&&correct===c.blanks.length);
  updateExplanation();
 }
 function grade(){attempts[index].checked=true;updateGrade()}
 function wrongWords(i){
  const c=clips[i],a=attempts[i];
  return c.blanks.map((b,id)=>({id,expected:b.word,answer:a.answers[id]||''})).filter(x=>norm(x.expected)!==norm(x.answer));
 }
 const causes={
  sound:[t('Âm thanh / phát âm','Sound / pronunciation')],
  grammar:[t('Ngữ pháp / dạng từ','Grammar / word form')],
  spelling:[t('Chính tả','Spelling')],
  meaning:[t('Từ vựng / nghĩa','Vocabulary / meaning')],
  omitted:[t('Bỏ sót từ','Missed word')],
  caption:[t('Phụ đề có thể sai','Possible caption error')],
  unclear:[t('Chưa đủ bằng chứng','Uncertain')]
 };
 function signature(i){return JSON.stringify(wrongWords(i))}
 function toggleExplanation(){
  const a=attempts[index],state=a.explanation;
  if(a.checked&&state?.status==='ready'&&state.signature===signature(index)){
   a.explanationOpen=!a.explanationOpen;updateExplanation();return;
  }
  return explain('auto');
 }
 function updateExplanation(){
  const a=attempts[index],wrong=wrongWords(index);
  const visible=a.checked&&wrong.length>0;
  why.hidden=!visible;why.disabled=false;why.textContent=t('Vì sao sai?','Why was I wrong?');
  why.setAttribute('aria-expanded','false');
  explanationPanel.hidden=true;explanationPanel.replaceChildren();
  if(!visible)return;
  const state=a.explanation;
  if(!state||state.signature!==signature(index))return;
  if(state.status==='ready'){
   why.textContent=a.explanationOpen?t('Ẩn lý do','Hide explanation'):t('Xem lý do','View explanation');
   if(!a.explanationOpen)return;
  }
  explanationPanel.hidden=false;why.setAttribute('aria-expanded','true');
  if(state.status==='loading'){
   why.disabled=true;why.textContent=t('Đang phân tích…','Analysing…');
   explanationPanel.append(E('p',t('AI đang phân tích các từ nghe sai…','AI is analysing the missed words…'),'ll-explain-note'));return;
  }
  if(state.status==='error'){
   explanationPanel.append(E('p',state.message,'ll-explain-note'));
   if(state.fallback)explanationPanel.append(B(t('Giải thích theo phụ đề','Explain from captions'),()=>explain('text'),'ll-why'));
   return;
  }
  if(state.status!=='ready')return;
  const data=state.data;
  explanationPanel.append(E('h4',t('Vì sao nghe sai?','Why you missed these words')));
  explanationPanel.append(E('p',data.basis==='audio'?t('AI đã nhận audio từ video. Nhận xét là ước lượng; phụ đề vẫn có thể sai.','AI received audio from the video. Findings are estimates; captions may still be inaccurate.'):t('Dựa trên phụ đề và câu trả lời. Chưa nghe audio thực tế.','Based on captions and your answer. Actual audio was not analysed.'),'ll-explain-note'));
  for(const mistake of wrong){
   const item=data.items?.find(x=>x.id===mistake.id);
   if(!item)continue;
   const card=E('article',null,'ll-explain-card'),pair=E('div',null,'ll-explain-pair');
   pair.append(E('span',mistake.answer||t('(bỏ trống)','(blank)'),'ll-typed'),E('span','→'),E('strong',mistake.expected,'ll-expected'));
   card.append(pair,E('small',(causes[item.cause]||causes.unclear)[0],'ll-explain-cause'));
   if(item.evidence==='unclear')card.append(E('small',t('Âm chưa đủ rõ để kết luận.','Audio evidence is unclear.'),'ll-explain-note'));
   if(data.basis==='audio'&&item.evidence==='text')card.append(E('small',t('Nhận xét này dựa trên ngữ cảnh chữ.','This finding is based on textual context.'),'ll-explain-note'));
   card.append(E('p',item.explanation));
   if(item.sound){const line=E('p');line.append(E('strong',t('Âm thanh: ','Sound: ')),document.createTextNode(item.sound));card.append(line)}
   if(item.tip){const line=E('p');line.append(E('strong',t('Nghe lại: ','Listen again: ')),document.createTextNode(item.tip));card.append(line)}
   explanationPanel.append(card);
  }
 }
 async function explain(mode){
  const i=index,a=attempts[i],wrong=wrongWords(i),sig=signature(i),c=clips[i];
  if(!a.checked||!wrong.length||disposed)return;
  if(a.explanation?.signature===sig&&a.explanation.status==='loading')return;
  if(a.explanation?.signature===sig&&a.explanation.status==='ready'&&mode==='auto'){a.explanationOpen=true;updateExplanation();return}
  const state={signature:sig,status:'loading'};a.explanation=state;a.explanationOpen=true;updateExplanation();
  if(!data.history_id){
   state.status='error';state.message=t('Không tìm thấy bài học đã lưu. Tạo lại bài YouTube rồi thử lại.','Saved lesson not found. Create the YouTube lesson again.');updateExplanation();return;
  }
  try{
   const send=typeof window.speakyFetch==='function'?window.speakyFetch:window.fetch.bind(window);
   const response=await send('/api/history/'+encodeURIComponent(data.history_id)+'/listening-explain',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({start:c.start,end:c.end,sentence:c.text,mistakes:wrong,lang:vi?'vi':'en',mode})
   });
   const result=await response.json();
   if(!response.ok){
    state.status='error';
    state.fallback=result.detail?.code==='audio_unavailable';
    state.message=state.fallback?t('Không truy cập được audio video này. Bạn có thể yêu cầu giải thích từ phụ đề.','Video audio could not be analysed. You can request a caption-based explanation instead.'):typeof result.detail==='string'?result.detail:t('Không phân tích được. Vui lòng thử lại.','Could not analyse. Please try again.');
   }else if(Array.isArray(result.items)&&['audio','text'].includes(result.basis)){
    state.status='ready';state.data=result;
   }else throw Error('Invalid response');
  }catch{state.status='error';state.message=t('Không kết nối được AI. Hãy thử lại.','AI connection failed. Please try again.')}
  if(!disposed&&index===i&&a.explanation===state)updateExplanation();
 }
 function draw(){
  const c=clips[index],attempt=attempts[index];counter.textContent=t('Câu ','Sentence ')+(index+1)+t(' / ',' of ')+clips.length;
  const source=data.transcript_source==='gemini_audio'?'Gemini':data.transcript_source==='supadata_native'?'Supadata':data.transcript_source==='openai_transcribe'?'OpenAI (dự phòng)':data.transcript_source==='mixed'?'Gemini / Supadata':'';
  timingNote.hidden=!c.estimated&&!source;
  timingNote.textContent=[source,c.estimated?t('Mốc phát ước lượng','Estimated playback timing'):''].filter(Boolean).join(' · ');
  sentence.classList.toggle('ll-long',tokens(c.text).length>27);sentence.replaceChildren();fields=[];hints=[];let pos=0;
  for(const [i,b] of c.blanks.entries()){
   sentence.append(document.createTextNode(c.text.slice(pos,b.index)));
   const input=E('input');input.type='text';input.autocomplete='off';input.autocapitalize='off';input.spellcheck=false;input.value=attempt.answers[i];
   input.setAttribute('aria-label',t('Từ còn thiếu ','Missing word ')+(i+1));
   input.oninput=()=>{attempt.answers[i]=input.value;if(attempt.checked){attempt.checked=false;updateGrade()}};
   input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(i+1<fields.length)fields[i+1].focus();else grade()}};
   const blank=E('span',null,'ll-blank'),hint=E('span',null,'ll-answer');
   hint.hidden=true;hint.id='ll-correct-answer-'+i;
   fields.push(input);hints.push(hint);blank.append(input,hint);pos=b.index+b.word.length;
   const suffix=c.text.slice(pos).match(/^[.,!?;:%…)\]"'”’]+/)?.[0];
   if(suffix){
    const unit=E('span',null,'ll-blank-unit');unit.append(blank,document.createTextNode(suffix));sentence.append(unit);pos+=suffix.length;
   }else sentence.append(blank);
  }
  sentence.append(document.createTextNode(c.text.slice(pos)));
  sentence.scrollTop=0;
  prev.disabled=index===0;next.disabled=index===clips.length-1;updateGrade();
 }
 function change(delta){const n=index+delta;if(n<0||n>=clips.length)return;index=n;setStatus();draw();cueCurrent()}
 function onPlayerState(state){if(disposed)return;playing=state===1;if(playing)applyRate();updatePlayer();}
 function onError(){if(disposed)return;playing=false;ready=false;updatePlayer();setStatus(t('Không phát được video nhúng này.','This embedded video is unavailable.'));}
 draw();updatePlayer();
 if(frame&&media.connect){
  setStatus(t('Đang tải video…','Loading video…'));frame.addEventListener('spokey-player-error',onError);
  media.connect(frame).then(controller=>{
   if(disposed||!root.isConnected||!frame.isConnected)return;
   player=controller;ready=true;player.watch(null);player.watchState(onPlayerState);setStatus();cueCurrent();
  }).catch(error=>{if(!disposed)setStatus(error.message)});
 }else setStatus(t('Không tìm thấy trình phát video.','Video player unavailable.'));
 const observer=new MutationObserver(()=>{if(!root.isConnected)cleanup()});
 observer.observe(document.body,{childList:true,subtree:true});
 function cleanup(){
  if(disposed)return;disposed=true;observer.disconnect();
  frame?.removeEventListener('spokey-player-error',onError);
  try{player?.watchState(null);player?.pause();player?.setRate(1)}catch{}
  transport.remove();explanationPanel.remove();workspace?.classList.remove('ll-layout');
  if(resultTitle)resultTitle.textContent=oldTitle;
  if(activeCleanup===cleanup)activeCleanup=null;
 }
 activeCleanup=cleanup;
}
window.SpeakyListeningLab={mount,dispose:()=>activeCleanup?.(),cleanCaption:stripNonSpeech,captionSentences,findOriginalSentence};
})();
