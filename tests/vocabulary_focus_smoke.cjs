// Exercise the actual vocabulary renderer with a saved legacy lesson.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const script=fs.readFileSync('static/script.js','utf8');
class E{
 constructor(tag,text='',cls=''){this.tagName=tag;this.text=text||'';this.className=cls;this.children=[];this.hidden=false;this.value='';this.attrs={}}
 append(...c){this.children.push(...c)}
 replaceChildren(...c){this.children=[];this.append(...c)}
 get textContent(){return this.text+this.children.map(x=>x.textContent).join('')}
 set textContent(v){this.text=v;this.children=[]}
 setAttribute(k,v){this.attrs[k]=v}
}
const walk=(r,p)=>[...(p(r)?[r]:[]),...r.children.flatMap(c=>walk(c,p))];
let playback=[];
const ctx={lang:'vi',saved:[],el:(a,b,c)=>new E(a,b,c),document:{createTextNode:t=>new E('#text',t)},$:()=>({tagName:'IFRAME'}),lessonTimestamp:t=>String(t),
 lessonPlayback:()=>({run:(...args)=>playback.push(args),repeat:(cue)=>playback.push(cue)}),
 window:{SpeakyListeningLab:{captionSentences:()=>[],findOriginalSentence:()=>({text:'Make a clear plan.',matchStart:7,matchEnd:17,complete:true})}}};
vm.createContext(ctx);vm.runInContext(script.slice(script.indexOf('function youtubeVocabularyCue('),script.indexOf('// Cache each selected answer')),ctx);
const host=new E('div'),data={history_id:'a'.repeat(32),segments:[{start:0,end:3,text:'Make a clear plan.'}]},words=[{phrase:'clear plan',category:'Collocation',meaning:'kế hoạch rõ ràng',thinking:{simple:'plan that is clear',simple_focus:'plan',source_focus:'clear',difference:'Concise phrasing.',why:'Clarifies the goal.',parts:[{term:'clear',meaning:'rõ'}],imagery:'Legacy decoding text',cue:'vision'},example:'Legacy example'}];
ctx.youtubeVocabulary(host,data,words);
assert.ok(host.textContent.includes('Cách suy nghĩ thông thường'));
assert.ok(host.textContent.includes('Concise phrasing.'));
assert.ok(!host.textContent.includes('Giải mã'));
assert.ok(!host.textContent.includes('Legacy decoding text'));
assert.ok(!host.textContent.includes('Legacy example'));
const buttons=walk(host,x=>x.tagName==='button');
buttons.find(b=>b.textContent==='▶ Nghe').onclick();
assert.deepEqual(playback[0],[0,3,false]);
buttons.find(b=>b.textContent==='↻ Lặp').onclick();
assert.equal(playback[1].start,0);
assert.equal(playback[1].end,3);
assert.ok(!host.textContent.includes('Câu gốc trong video'));
assert.ok(!host.textContent.includes('Make a clear plan.'));
assert.equal(walk(host,x=>x.tagName==='details').length,0);
assert.ok(buttons.find(b=>b.textContent==='+ Lưu'));
assert.ok(walk(host,x=>x.tagName==='strong'&&x.textContent==='clear plan').length);
assert.equal(walk(host,x=>x.tagName==='mark').length,0);
assert.equal(buttons.find(b=>b.textContent==='Bổ sung cách tư duy (AI)').hidden,true,'usable legacy comparison needs no AI');
assert.equal(walk(host,x=>x.className==='youtube-vocab-missing-thinking').length,0);
const detailed=new E('div');
words[0].thinking={simple:'plan that is clear',simple_focus:'direct',ordinary:'a plan that is clear',ordinary_focus:'Nói trực tiếp.',source_focus:'Tính từ đứng trước danh từ.',difference:'Both are understandable; the source is compact.',why:'A concise phrase fits quick conversation.',word_choices:[{term:'clear',reason:'Emphasizes clarity without a relative clause.'}]};
ctx.youtubeVocabulary(detailed,data,words);
assert.ok(detailed.textContent.includes('Cách suy nghĩ thông thường'));
assert.ok(detailed.textContent.includes('Cách nói trong video'));
assert.ok(detailed.textContent.includes('Khác biệt:'));
assert.ok(detailed.textContent.includes('Emphasizes clarity without a relative clause.'));
assert.equal(walk(detailed,x=>x.tagName==='button').find(b=>b.textContent==='Bổ sung cách tư duy (AI)').hidden,true,'completed comparison is cached');
assert.ok(!detailed.textContent.includes('Giải mã'));
assert.ok(!detailed.textContent.includes('Câu gốc trong video'));
assert.ok(!detailed.textContent.includes('Make a clear plan.'));
const optional=new E('div');
delete words[0].thinking.why;
delete words[0].thinking.simple;
delete words[0].thinking.simple_focus;
ctx.youtubeVocabulary(optional,data,words);
assert.ok(optional.textContent.includes('Cách suy nghĩ thông thường'));
assert.ok(optional.textContent.includes('Khác biệt:'));
assert.ok(optional.textContent.includes('Both are understandable'));
assert.equal(walk(optional,x=>x.className==='youtube-vocab-missing-thinking').length,0);
const missing=new E('div');
delete words[0].thinking;
ctx.youtubeVocabulary(missing,data,words);
assert.ok(missing.textContent.includes('Phần so sánh đang chờ bổ sung'));
assert.equal(walk(missing,x=>x.className==='youtube-vocab-missing-thinking')[0].children.some(x=>x.tagName==='button'),false);
console.log('Vocabulary focus: readable source emphasis, simplified comparison, legacy fields hidden, playback and save controls retained');
