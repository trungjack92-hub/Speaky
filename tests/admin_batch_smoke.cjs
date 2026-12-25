// Execute actual range controls with synthetic responses; no provider calls.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('static/script.js','utf8');
const view=source.slice(source.indexOf('function showYouTube('),source.indexOf('function youtubeClipURL('));
class Element{
 constructor(tag,text='',cls=''){this.tagName=tag;this.textContent=text||'';this.className=cls;this.children=[];this.value='';this.hidden=false;this.disabled=false;this.style={setProperty(){}};this.classList={add(){},remove(){}};this.dataset={};this.isConnected=true}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=nodes}
 get firstElementChild(){return this.children[0]||null}
 setAttribute(){}
 querySelector(){return null}
}
const find=(node,pred)=>pred(node)?node:node.children.map(c=>find(c,pred)).find(Boolean);
async function scenario(role,length,fail=false){
 const workspace=new Element('div'),requests=[],displayed=[];
 const context={window:{SpeakyAuth:{role:()=>role}},document:{querySelector:()=>null},$:id=>id==='workspace'?workspace:null,el:(a,b,c)=>new Element(a,b,c),
   crypto:{randomUUID:()=> 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'},
   localStorage:{getItem:()=>null},busy:false,lang:'en',confirm:()=>true,youtubeClipURL:()=>'',youtubeController:async()=>({duration:()=>length}),showResults(d){displayed.push(d)},
   speakyFetch:async(path,opt)=>{const body=JSON.parse(opt.body);if(path.includes('timeline'))return {ok:true,json:async()=>({media_source:'youtube',youtube_id:'abcdefghijk',end:length})};
    requests.push(body);
    if(fail&&requests.length===2)return {ok:false,json:async()=>({detail:'mock failure'})};
    if(body.batch_id&&body.start===body.batch_start)return {ok:true,json:async()=>({batch_pending:true})};
    return {ok:true,json:async()=>({history_id:'a'.repeat(32),youtube_id:'abcdefghijk',clip_start:body.batch_start??body.start,clip_end:body.batch_end??body.end,segments:[]})}
   }};
 vm.createContext(context);vm.runInContext(view+'\nshowYouTube()',context);
 const button=text=>find(workspace,n=>n.tagName==='button'&&n.textContent===text);
 const url=find(workspace,n=>n.type==='url');url.value='https://www.youtube.com/watch?v=abcdefghijk';await button('Tải thời lượng').onclick();
 const full=button('Select full video');assert.equal(full.hidden,role!=='admin'||length>300);
 const max=role==='admin'?300:180;
 const firstRange=Math.min(length,max);
 assert.ok(find(workspace,n=>n.type==='range'&&n.value===String(firstRange)));
 if(length>max){
  const slider=find(workspace,n=>n.type==='range'&&n.value===String(firstRange));
  slider.value=String(length);slider.oninput();
 }else if(role==='admin')full.onclick();
 const start=Math.max(0,length-max),end=length;
 await button('Tạo bài học').onclick();
 const ranges=()=>requests.map(b=>[b.start,b.end]);
 if(end-start<=180){
  assert.deepEqual(ranges(),[[start,end]]);
 }else{
  assert.deepEqual(ranges(),[[start,start+180],[start+180,end]]);
  assert.ok(requests.every(b=>b.batch_id===requests[0].batch_id&&b.batch_start===start&&b.batch_end===end));
  if(fail){
   assert.equal(displayed.length,0);
   await button('Tạo bài học').onclick();
   assert.deepEqual(ranges(),[[start,start+180],[start+180,end],[start,start+180],[start+180,end]]);
   assert.ok(requests.every(b=>b.batch_id===requests[0].batch_id));
  }
 }
 assert.equal(displayed.length,1);
 assert.deepEqual([displayed[0].clip_start,displayed[0].clip_end],[start,end]);
}
(async()=>{await scenario('admin',211);await scenario('admin',300);await scenario('admin',550);await scenario('admin',211,true);await scenario('member',550);console.log('Unified video: 5-minute admin cap, member 3-minute cap, one final result, retry with same batch ID OK')})().catch(e=>{console.error(e);process.exitCode=1});
