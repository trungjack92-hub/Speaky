// Actual tab list and removal of related context UI, isolated from provider calls.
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
const published=[];
const ctx={URL,lang:'en',window:{SpeakyCommunityHome:{publishFromHistory:(host,lesson)=>published.push(lesson)},SpeakyListeningLab:{dispose(){}}},$:id=>id==='workspace'?host:null,el:(tag,text,cls)=>new E(tag,text,cls),historyAudio:null,chosen:null,
 document:{createTextNode:text=>new E('#text',text)},localAPI:async(path)=>{calls.push(path);return research}};
ctx.answerInfographicControl=()=>new E('button','Infographic');
ctx.speakyFetch=async path=>{calls.push(path);return {ok:true,json:async()=>({expression_coaching:[{title:'Plan clearly',quote:'We need a roadmap.',transfer:'Lead with an aim.',steps:[{role:'Aim',quote:'We need a roadmap.',explanation:'Show the goal.',phrases:[{phrase:'roadmap',effect:'Clear direction',example:'Make a roadmap for the project.'}],imagery:'A map represents direction.',frame:'We need a plan for ...'}]}]})}};
vm.createContext(ctx);vm.runInContext(script.slice(start,end)+script.slice(script.indexOf('function transcriptReadableText('),script.indexOf('function youtubeTranscript('))+script.slice(script.indexOf('function youtubeExpressionCoach('),script.indexOf('function youtubeAnswerCoach(')),ctx);
(async()=>{
 const d={related_context:{en:research},title:'Original video',youtube_id:'abcdefghijk',history_id:'a'.repeat(32),analysis:{overview:{summary:'Original summary',takeaway:'Takeaway',topics:[]},vocabulary:[],grammar:[]}};
 ctx.showResults(d);
 const nav=walk(host,x=>x.className==='result-tabs')[0];
 assert.deepEqual(nav.children.map(x=>x.textContent),['Overview','Transcript','Listening Lab','Vocabulary','Grammar']);
 assert.ok(host.textContent.includes('Original summary'));
 const publish=walk(host,x=>x.textContent==='Publish to Home')[0];assert.ok(publish);publish.click();assert.equal(published[0].id,d.history_id);
 assert.ok(!host.textContent.includes('Beyond the video'));
 assert.ok(!host.textContent.includes('Find related context'));
 assert.ok(!host.textContent.includes('Related background.'));
 assert.equal(calls.length,0);assert.equal(d.related_context.en,research);
 nav.children[0].click();assert.equal(calls.length,0);assert.ok(!host.textContent.includes('Related background.'));
 assert.equal(calls.filter(x=>x.includes('youtube-expression-coach')).length,0);
 // Legacy renderer remains available for saved content and older callers.
 const legacy=new E('div');ctx.youtubeExpressionCoach(legacy,d);
 const coach=walk(legacy,x=>x.tagName==='button'&&x.textContent==='Analyse expression (AI)')[0];
 assert.ok(coach);await coach.click();
 assert.ok(legacy.textContent.includes('We need a roadmap.'));
 assert.ok(legacy.textContent.includes('A map represents direction.'));
 assert.ok(legacy.textContent.includes('Make a roadmap for the project.'));
 assert.ok(legacy.textContent.includes('Lead with an aim.'));
 assert.ok(legacy.textContent.includes('Question & answer analysis (optional)'));
 assert.equal(calls.filter(x=>x.includes('youtube-expression-coach')).length,1);
 nav.children[0].click();ctx.youtubeExpressionCoach(legacy,d);
 assert.equal(calls.filter(x=>x.includes('youtube-expression-coach')).length,1);
 // Header action is independent of the selected learning tab and member role.
 const mounted=[];
 d.lesson_version={lesson_code:'ABC123DEF',data_version:'000000000'};
 ctx.window.SpeakyLessonVersion={render(meta){meta.append(new E('span','Version'))},mountSingle(action,id){mounted.push(id);action.append(new E('button','Upgrade lesson'))}};
 ctx.window.SpeakyAuth={role:()=> 'admin'};
 const adminPage=ctx.showResults(d);
 assert.deepEqual(mounted,[d.history_id]);
 assert.equal(walk(adminPage,x=>x.tagName==='button'&&x.textContent==='Upgrade lesson').length,1);
 assert.equal(walk(adminPage,x=>x.className==='result-tabs').length,1);
 ctx.window.SpeakyAuth={role:()=> 'member'};
 const memberPage=ctx.showResults(d);
 assert.equal(walk(memberPage,x=>x.tagName==='button'&&x.textContent==='Upgrade lesson').length,0);
 assert.equal(mounted.length,1);
 console.log('Overview, five-tab layout and legacy Expression Coach: original wording, logical moves, phrases, imagery, saved enrichment, preserved Q&A, related context hidden without data deletion OK');
})().catch(e=>{console.error(e);process.exitCode=1});
