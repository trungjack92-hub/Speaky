const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const script=fs.readFileSync('static/script.js','utf8');
class E{
 constructor(tag,text='',cls=''){this.tagName=tag;this.text=text||'';this.className=cls;this.children=[];this.hidden=false;this.value='';this.attrs={};this.dataset={};this.open=false}
 append(...c){for(const x of c){if(x.parent)x.parent.children=x.parent.children.filter(y=>y!==x);x.parent=this;this.children.push(x)}}
 replaceChildren(...c){for(const x of this.children)x.parent=null;this.children=[];this.append(...c)}
 get textContent(){return this.text+this.children.map(x=>x.textContent).join('')}
 set textContent(v){this.text=v;this.children=[]}
 setAttribute(k,v){this.attrs[k]=v}
}
const walk=(r,p)=>[...(p(r)?[r]:[]),...r.children.flatMap(c=>walk(c,p))];
const ctx={lang:'vi',saved:[],el:(a,b,c)=>new E(a,b,c),document:{createTextNode:t=>new E('#text',t)},$:()=>({tagName:'IFRAME'}),lessonTimestamp:t=>String(t),lessonPlayback:()=>({run:()=>{},repeat:()=>{}}),window:{SpeakyListeningLab:{captionSentences:()=>[]}}};
vm.createContext(ctx);vm.runInContext(script.slice(script.indexOf('function youtubeVocabularyCue('),script.indexOf('// Cache each selected answer')),ctx);
const host=new E('div'),data={segments:[{start:0,end:3,text:'Be bold. Looks stunning. Old phrase.'}]};
const row=(phrase,group,rank,priority)=>({phrase,topic_group:group,topic_group_order:rank,topic_priority:priority,topic_category:'Spoken expression',category:'Old category',topic_classification_version:2,meaning:'Meaning'});
ctx.youtubeVocabulary(host,data,[row('Be bold','Khích lệ',3,'core'),row('Looks stunning','Đánh giá món ăn',1,'core'),row('Old phrase','Incidental',4,'extra')]);
const headings=walk(host,e=>e.tagName==='h3');
assert.deepEqual(headings.map(e=>e.textContent),['Đánh giá món ăn','Khích lệ']);
const extra=walk(host,e=>e.tagName==='details')[0];
assert.equal(extra.open,false);assert.equal(extra.hidden,false);
assert.match(extra.textContent,/Old phrase/);
assert.ok(!host.textContent.includes('Old category'));
assert.ok(walk(extra,e=>e.tagName==='button').some(e=>e.textContent==='+ Lưu'));
const search=walk(host,e=>e.tagName==='input')[0];
search.value='Old phrase';search.oninput();
assert.equal(extra.open,true);assert.equal(extra.hidden,false);
search.value='Looks stunning';search.oninput();
assert.equal(extra.hidden,true);
console.log('Semantic vocabulary: order, collapsed extras, searchable source phrases, existing save controls verified');
