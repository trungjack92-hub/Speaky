/* FluenBee Learning Hub bridge V1 — authenticated, read-only export. */
(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SpeakyHubExport = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function(){
  'use strict';
  const obj = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {};
  const list = x => Array.isArray(x) ? x : [];
  const str = x => typeof x === 'string' ? x.trim() : typeof x === 'number' && Number.isFinite(x) ? String(x) : '';
  const first = (...xs) => xs.map(str).find(Boolean) || '';
  const lines = (...xs) => xs.map(str).filter(Boolean).join('\n');
  const idOk = x => /^[a-f0-9]{32}$/i.test(str(x));
  const CATS = {'News':'Tin tức','Current Affairs':'Tin tức','Technology':'Công nghệ','Science':'Công nghệ','Workplace':'Công việc','Business':'Công việc','Career':'Công việc','Lifestyle':'Đời sống','Daily Life':'Đời sống','Travel':'Du lịch','Food':'Ẩm thực','Sports':'Thể thao','Sport':'Thể thao','Other':'Khác'};
  const known = new Set([...Object.values(CATS),'Khác']);
  function category(data, analysis, row) {
    const proposed = [row.category,data.category,...list(row.topics),...list(analysis.community_topics),...list(data.community_topics)];
    return proposed.map(x=>CATS[str(x)] || (known.has(str(x)) ? str(x) : '')).find(Boolean) || 'Khác';
  }
  function seconds(x) {
    if (typeof x === 'number' && Number.isFinite(x) && x>=0) return x;
    if (typeof x === 'string' && /^\d+(?::\d{1,2}){0,2}(?:\.\d+)?$/.test(x.trim())) return x.trim().split(':').reduce((a,b)=>a*60+Number(b),0);
    return 0;
  }
  function duration(data,row) {
    const start=seconds(data.clip_start), end=seconds(data.clip_end);
    const raw=first(data.duration,row.duration);
    const n=end>start?end-start:seconds(raw);
    return n>0?Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0'):'';
  }
  function safeUrl(v) {
    try { const u=new URL(str(v)); return u.protocol==='https:'||u.protocol==='http:' ? u.href : ''; } catch { return ''; }
  }
  function mediaData(data) {
    const yid=str(data.youtube_id);
    let url=/^[\w-]{11}$/.test(yid)?'https://www.youtube.com/watch?v='+yid:'';
    if (!url) url=[data.audio_url,data.media_url,data.video_url,data.youtube_url,data.source_url,data.url].map(safeUrl).find(Boolean)||'';
    return url;
  }
  function transcript(data, analysis) {
    const translations=new Map(list(analysis.segment_translations).map(t=>[str(t?.id),first(t?.translation,t?.vi)]).filter(x=>x[0]));
    const source=Array.isArray(data.segments)?data.segments:Array.isArray(data.transcript)?data.transcript:[];
    if(source.length) return source.map(s=>typeof s==='string'?{time:0,text:s,vi:''}:{time:seconds(s?.start??s?.time??s?.timestamp),text:first(s?.text,s?.sentence,s?.en),vi:first(s?.translation,s?.vi,translations.get(str(s?.id)))}).filter(x=>x.text);
    const full=first(data.transcript,analysis.transcript);
    return full?full.split(/\r?\n/).filter(s=>s.trim()).map(text=>({time:0,text:text.trim(),vi:''})):[];
  }
  function vocabulary(data, analysis) {
    const source=list(analysis.vocabulary).length?list(analysis.vocabulary):list(data.vocabulary);
    return source.map(w=>{
      if(typeof w==='string')return {phrase:w,meaning:'',explanation:'',example:''};
      const t=obj(w?.thinking);
      const choices=list(t.word_choices).map(v=>lines(first(v?.term),first(v?.reason))).filter(Boolean).join('\n');
      return {phrase:first(w?.phrase,w?.word,w?.term),meaning:first(w?.meaning,w?.translation,w?.vi),explanation:lines(first(w?.explanation,w?.usage,w?.note),t.ordinary?'Cách diễn đạt khác: '+str(t.ordinary):str(t.simple),t.ordinary_focus,t.source_focus,choices,t.difference,t.why),example:first(w?.example,w?.source_sentence,w?.sentence,w?.context)};
    }).filter(w=>w.phrase);
  }
  function questions(data,analysis) {
    const coach=obj(analysis.answer_coach||data.answer_coach);
    const source=[analysis.qa,data.qa,analysis.questions_answers,data.questions_answers,coach.questions,coach.items,analysis.questions,data.questions].find(x=>Array.isArray(x)&&x.length)||[];
    return source.map(q=>({question:first(q?.question,q?.prompt),answer:first(q?.answer,q?.model_answer,q?.sample_answer,q?.response)})).filter(q=>q.question&&q.answer);
  }
  function exercises(data,analysis) {
    const lab=obj(data.listening_lab||analysis.listening_lab);
    const source=[data.exercises,analysis.exercises,data.listening_exercises,analysis.listening_exercises,lab.exercises,lab.items].find(x=>Array.isArray(x)&&x.length)||[];
    return source.map(e=>{
      const sentence=first(e?.sentence,e?.blank_sentence,e?.prompt,e?.question);
      return {sentence,answer:first(e?.answer,e?.correct_answer,e?.missing_word),why:first(e?.why,e?.explanation,e?.why_wrong),time:seconds(e?.time??e?.start)};
    }).filter(e=>e.sentence&&/_+|\[blank\]/i.test(e.sentence)&&e.answer);
  }
  function mapText(data, analysis) {
    const raw=data.mindmap??analysis.mindmap??data.mind_map??analysis.mind_map;
    if(typeof raw==='string')return raw.trim();
    if(!raw||typeof raw!=='object')return '';
    const heading=first(raw.title,raw.topic,raw.central_idea,raw.main_idea);
    const branches=list(raw.branches).length?raw.branches:list(raw.nodes);
    const out=branches.map(b=>typeof b==='string'?b:lines(first(b?.title,b?.label,b?.text,b?.idea),...list(b?.points).map(p=>typeof p==='string'?p:first(p?.text,p?.phrase,p?.label)))).filter(Boolean);
    return heading&&out.length?lines(heading,...out):'';
  }
  function toHub(row, detail) {
    row=obj(row);detail=obj(detail);
    const data=obj(detail.data);
    const a=obj(data.analysis);
    const id=first(row.id,detail.id,data.history_id);
    if(!idOk(id))throw Error('ID lịch sử không hợp lệ');
    const kind=first(detail.kind,row.kind,data.kind);
    const source=first(data.media_source).toLowerCase();
    if(!/^(youtube|audio|video|podcast|omny)$/i.test(kind))throw Error('Loại bài không phải video/audio');
    const title=first(detail.title,row.title,data.title,data.media_title);
    if(!title)throw Error('Bài học không có tiêu đề');
    const url=mediaData(data);
    const overview=obj(a.overview);
    const infographic=typeof data.infographic==='string'?safeUrl(data.infographic):safeUrl(a.infographic);
    const what=source==='omny'||/^(audio|podcast|omny)$/i.test(kind)?'Audio':'Video';
    const item={id:'speaky-'+id.toLowerCase(),title,category:category(data,a,row),kind:what,url,duration:duration(data,row),description:lines(first(overview.summary, data.summary, a.summary, data.description),overview.takeaway),transcript:transcript(data,a),words:vocabulary(data,a),qa:questions(data,a),exercises:exercises(data,a),mindmap:mapText(data,a),infographic,status:'Chưa học',notes:!url&&what==='Audio'?'Audio riêng tư vẫn được lưu tại FluenBee. Mở lại trong History nếu cần nghe bản gốc.':'',sample:false};
    return item;
  }
  function historyRows(payload) {
    const rows=Array.isArray(payload)?payload:list(payload?.items);
    if(!Array.isArray(payload)&&!Array.isArray(payload?.items))throw Error('API History trả định dạng chưa được hỗ trợ.');
    return rows.filter(r=>r&&idOk(r.id)&&/^(youtube|audio|video|podcast|omny)$/i.test(str(r.kind)));
  }
  return {toHub,historyRows};
});
