// Actual tab list and related context UI, isolated from provider calls.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const script=fs.readFileSync('static/script.js','utf8');
const start=script.indexOf('function showResults('),end=script.indexOf('function interactiveTranscript(');
class E{
 constructor(tag,text='',cls=''){this.tagName=tag;this.text=text||'';this.className=cls;this.children=[];this.classList={toggle(){}};this.hidden=false;this.isConnected=true;this.disabled=false}
 append(...c){for(const n of c){if(n.parent)n.parent.children=n.parent.children.filter(x=>x!==n);n.parent=this;this.children.push(n)}}
 replaceChildren(...c){this.children=[];this.append(...c)}
 get firstChild(){return this.children[0]}
 get childNodes(){return this.children}
 get textContent(){return this.text+this.children.map(x=>x.textContent).join('')}
 set textContent(t){this.text=t;this.children=[]}
 setAttribute(){}
 click(){return this.onclick?.()}
}
const walk=(root,p)=>[...(p(root)?[root]:[]),...root.children.flatMap(x=>walk(x,p))];
const host=new E('div'),calls=[];
const research={blocks:[{text:'Related background.',citations:[{url:'https://example.org/context',title:'Context',end:19},{url:'javascript:alert(1)',title:'Invalid',end:19}]}]};
const ctx={URL,lang:'en',window:{SpeakyListeningLab:{dispose(){}}},$:id=>id==='workspace'?host:null,el:(tag,text,cls)=>new E(tag,text,cls),historyAudio:null,chosen:null,
 document:{createTextNode:text=>new E('#text',text)},localAPI:async(path)=>{calls.push(path);return research}};
vm.createContext(ctx);vm.runInContext(script.slice(start,end),ctx);
(async()=>{
 const d={title:'Original video',youtube_id:'abcdefghijk',history_id:'a'.repeat(32),analysis:{overview:{summary:'Original summary',takeaway:'Takeaway',topics:[]},vocabulary:[],grammar:[]}};
 ctx.showResults(d);
 const nav=walk(host,x=>x.className==='result-tabs')[0];
 assert.deepEqual(nav.children.map(x=>x.textContent),['Overview','Transcript','Listening Lab','Answer Coach','Vocabulary','Grammar']);
 assert.ok(host.textContent.includes('Original summary'));
 assert.ok(host.textContent.includes('Beyond the video'));
 const button=walk(host,x=>x.textContent==='Find related context')[0];assert.ok(button);
 await button.click();
 assert.equal(calls.length,1);
 assert.ok(host.textContent.includes('Related background.'));
 const cites=walk(host,x=>x.className==='video-context-citation');assert.equal(cites.length,1);assert.equal(cites[0].href,'https://example.org/context');
 nav.children[0].click();assert.equal(calls.length,1);assert.ok(host.textContent.includes('Related background.'));
 console.log('Overview: first tab, removed 3 tabs, explicit cited research, cached result and safe links OK');
})().catch(e=>{console.error(e);process.exitCode=1});
