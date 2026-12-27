const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
class Node {
 constructor(tag,text,cls){this.tag=tag;this.textContent=text??'';this.className=cls||'';this.children=[];this.parent=null;this.hidden=false;this.dataset={};this.attrs={};this.props={};this.style={setProperty:(k,v)=>this.props[k]=v};this.value='';this.isConnected=true;this.scrollTop=0;this.classList={add:c=>{this.className+=' '+c},toggle:(c,on)=>{this.className=this.className.split(' ').filter(x=>x!==c).concat(on?[c]:[]).join(' ')}};}
 append(...nodes){for(const n of nodes){if(n.parent)n.parent.children=n.parent.children.filter(x=>x!==n);n.parent=this;this.children.push(n)}}
 replaceChildren(...nodes){for(const n of this.children)n.parent=null;this.children=[];this.append(...nodes)}
 setAttribute(k,v){this.attrs[k]=String(v)}
}
function walk(n,cls){return [...(n.className.split(' ').includes(cls)?[n]:[]),...n.children.flatMap(c=>walk(c,cls))]}
const get=(n,c)=>walk(n,c)[0];
let stopped=0,actions=0;
const sandbox={window:{SpeakyAuth:{role:()=> 'visitor'},SpeakyVisualWordBuilding:{visibleWords:ws=>ws.filter(w=>!w.hide),mount:()=>{}}},lang:'vi',el:(t,s,c)=>new Node(t,s,c),document:{createTextNode:t=>new Node('#text',t)},youtubeVocabularyCue:()=>({start:0,end:1}),youtubeVocabularyActions:()=>{let a=new Node('div',null,'actions');a.onclick=()=>actions++;return a},lessonPlayback:()=>({stopCardRepeat:()=>stopped++})};
const source=fs.readFileSync('static/script.js','utf8');
vm.runInNewContext(source.slice(source.indexOf('const youtubeVocabularyViewState='),source.indexOf('// Cache each selected answer independently')),sandbox);
const words=[
 {phrase:'flustered',meaning:'bối rối',topic_group:'Cảm xúc',topic_group_order:2},
 {phrase:'pile of rubbish',meaning:'đống rác',topic_group:'Đánh giá',topic_group_order:1},
 {phrase:'looks stunning',meaning:'tuyệt đẹp',topic_group:'Đánh giá',topic_group_order:1},
 {phrase:'not a soggy patch',meaning:'không bị nhão',topic_group:'Kết cấu',topic_group_order:3},
 {phrase:'supplementary',meaning:'bổ sung',topic_classification_version:2,topic_priority:'extra'},
 {phrase:'hidden routine question',meaning:'hidden',hide:true}
];
const before=JSON.stringify(words),data={segments:[]},host=new Node('div');
const redraw=sandbox.youtubeVocabulary(host,data,words);
const cards=()=>walk(host,'youtube-vocab-card').filter(c=>!c.hidden);
const phrase=()=>cards()[0]?.children[0].children.find(c=>c.tag==='h4')?.textContent;
const next=get(host,'youtube-vocab-next'),prev=get(host,'youtube-vocab-previous'),mode=get(host,'youtube-vocab-view-mode'),counter=get(host,'youtube-vocab-counter');
assert.equal(phrase(),'pile of rubbish');assert.equal(cards().length,1);assert.equal(counter.textContent,'1 / 5');assert.equal(prev.disabled,true);
const group=cards()[0].parent;const color=group.props['--vocab-topic-ink'];
const content=get(host,'youtube-vocab-scroll');content.scrollTop=145;next.onclick();assert.equal(phrase(),'looks stunning');assert.equal(content.scrollTop,0);assert.equal(cards()[0].parent.props['--vocab-topic-ink'],color);
next.onclick();assert.equal(phrase(),'flustered');assert.notEqual(cards()[0].parent.props['--vocab-topic-ink'],color);
redraw();assert.equal(phrase(),'flustered');assert.equal(counter.textContent,'3 / 5');
next.onclick();next.onclick();assert.equal(phrase(),'supplementary');assert.equal(next.disabled,true);assert.equal(cards()[0].parent.open,true);
next.onclick();assert.equal(phrase(),'supplementary');
prev.onclick();assert.equal(phrase(),'not a soggy patch');
assert.equal(get(host,'youtube-vocab-search'),undefined);
assert.equal(host.children[host.children.length-1],get(host,'youtube-vocab-navigation'));
assert.equal(content.children[0],get(host,'youtube-vocab-topics'));
prev.onclick();prev.onclick();prev.onclick();assert.equal(phrase(),'pile of rubbish');
mode.onclick();assert.equal(cards().length,5);assert.equal(next.hidden,true);assert.equal(get(host,'youtube-vocab-extra').open,false);
mode.onclick();assert.equal(phrase(),'pile of rubbish');assert.equal(cards().length,1);
next.onclick();get(cards()[0],'actions').onclick();assert.equal(actions,1);
const laterHost=new Node('div');sandbox.youtubeVocabulary(laterHost,data,words);
assert.equal(get(laterHost,'youtube-vocab-counter').textContent,'2 / 5');
assert.equal(JSON.stringify(words),before);
assert.ok(stopped>0);
console.log('Vocabulary navigation, group colors, bottom controls, list mode, selection retention and original data: PASS');

const mixed=words.slice(0,4).map((w,i)=>({...w,illustrated:i<2}));
sandbox.window.SpeakyVisualWordBuilding.mount=(w)=>w.illustrated?new Node('figure'):undefined;
const h=new Node('div');sandbox.youtubeVocabulary(h,{segments:[]},mixed);
const lane=walk(h,'youtube-vocab-lane'),count=get(h,'youtube-vocab-counter');
assert.equal(count.textContent,'1 / 2');
assert.equal(lane[0].attrs['aria-pressed'],'true');
get(h,'youtube-vocab-next').onclick();assert.equal(count.textContent,'2 / 2');
lane[1].onclick();assert.equal(count.textContent,'1 / 2');
get(h,'youtube-vocab-view-mode').onclick();assert.equal(walk(h,'youtube-vocab-card').filter(x=>!x.hidden).length,2);
lane[0].onclick();assert.equal(count.textContent,'2 / 2');
assert.equal(walk(h,'youtube-vocab-card').filter(x=>!x.hidden).length,1);
lane[1].onclick();assert.equal(walk(h,'youtube-vocab-card').filter(x=>!x.hidden).length,2);
console.log('Independent visual/text-only lanes, counts and list state: PASS');
