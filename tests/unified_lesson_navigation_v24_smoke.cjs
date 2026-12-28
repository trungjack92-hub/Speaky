const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
class Element{
 constructor(tag,text,cls){this.tag=tag;this.textContent=text??'';this.cls=cls??'';this.children=[];this.attrs={};this.classList={add:c=>this.cls+=' '+c};this.scrollTop=0}
 append(...c){this.children.push(...c)}
 prepend(...c){this.children.unshift(...c)}
 replaceChildren(...c){this.children=c}
 setAttribute(k,v){this.attrs[k]=v}
}
const source=fs.readFileSync('static/script.js','utf8');
const fragment=source.slice(source.indexOf('const youtubeStudyPageState='),source.indexOf('function showResults(d){'));
assert(fragment.includes('function youtubeOverviewPages'));
const c=vm.createContext({el:(...args)=>new Element(...args)});
vm.runInContext(fragment,c);
const {youtubeStudyPages:render,youtubeOverviewPages:overview}=c;
const data={},pages=[new Element('article','One'),new Element('article','Two'),new Element('article','Three')];
const panel=new Element('div');
render(panel,data,'grammar',pages,'Empty','vi');
const [tools,scroll,nav]=panel.children[0].children;
assert.equal(tools.cls,'youtube-vocab-tools');
assert.equal(scroll.cls,'youtube-vocab-scroll');
assert.equal(nav.cls,'youtube-vocab-navigation');
const [prev,count,next,list]=nav.children;
assert.equal(count.textContent,'1 / 3');assert.equal(prev.disabled,true);
scroll.scrollTop=200;next.onclick();assert.equal(scroll.children[0],pages[1]);assert.equal(scroll.scrollTop,0);
next.onclick();assert.equal(next.disabled,true);assert.equal(count.textContent,'3 / 3');
list.onclick();assert.equal(scroll.children.length,3);assert(prev.disabled&&next.disabled);
list.onclick();assert.equal(scroll.children[0],pages[2]);prev.onclick();assert.equal(count.textContent,'2 / 3');
const reopened=new Element('div');render(reopened,data,'grammar',pages,'Empty','vi');
assert.equal(reopened.children[0].children[2].children[1].textContent,'2 / 3');
const overviewPanel=new Element('div');
overview(overviewPanel,data,{overview:{summary:'Summary',takeaway:'Takeaway',topics:['Food']},grammar:[]},[],'vi');
const [_,oScroll,oNav]=overviewPanel.children[0].children;
assert.equal(oNav.children[1].textContent,'1 / 3');
assert.equal(oScroll.children[0].children[1].children[1].textContent,'Summary');
oNav.children[2].onclick();assert.equal(oScroll.children[0].children[0].children[1].textContent,'Takeaway');
const empty=new Element('div');overview(empty,{reviewed_lesson:true},{},[],'vi');
assert.equal(empty.children[0].children[2].children[1].textContent,'0 / 0');
assert.match(empty.children[0].children[1].children[0].textContent,/chờ duyệt/);
assert(empty.children[0].children[2].children[0].disabled);
assert(source.includes("if(timedLesson){youtubeOverviewPages(panel,d,a,words,lang);return}"));
assert(source.includes("pagedGrammar=timedLesson&&name==='Grammar'"));
assert(!fs.readFileSync('static/copyright-checker-v1.css','utf8').includes('data-study-tab='));
console.log('V2.4 native layout anchor, paging, bounds, list toggle, overview and pending state passed.');
