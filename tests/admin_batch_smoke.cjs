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
 addEventListener(){}
 pause(){}
 querySelector(){return null}
}
const find=(node,pred)=>pred(node)?node:node.children.map(c=>find(c,pred)).find(Boolean);
async function scenario(role,length,fail=false,source='youtube'){
 const workspace=new Element('div'),requests=[],displayed=[];
 const context={window:{SpeakyAuth:{role:()=>role}},document:{querySelector:()=>null},$:id=>id==='workspace'?workspace:null,el:(a,b,c)=>new Element(a,b,c),
   crypto:{randomUUID:()=> 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'},
   localStorage:{getItem:()=>null},busy:false,lang:'en',confirm:()=>true,youtubeClipURL:()=>'',youtubeController:async()=>({duration:()=>length}),showResults(d){displayed.push(d)},
   speakyFetch:async(path,opt)=>{const body=JSON.parse(opt.body);if(path.includes('timeline'))return {ok:true,json:async()=>(source==='omny'?{media_source:source,omny_asset:'asset',audio_url:'/api/omny/preview/asset',end:length}:{media_source:source,youtube_id:'abcdefghijk',end:length})};
    requests.push(body);
    if(fail&&requests.length===1)return {ok:false,json:async()=>({detail:'mock failure'})};
    return {ok:true,json:async()=>({history_id:'a'.repeat(32),media_source:source,youtube_id:'abcdefghijk',clip_start:body.start,clip_end:body.end,segments:[]})}
   }};
 vm.createContext(context);vm.runInContext(view+'\nshowYouTube()',context);
 const button=text=>find(workspace,n=>n.tagName==='button'&&n.textContent===text);
 const url=find(workspace,n=>n.type==='url');url.value=source==='omny'?'https://omny.fm/shows/demo/episode':'https://www.youtube.com/watch?v=abcdefghijk';await button('Tải thời lượng').onclick();
 const full=button(source==='omny'?'Select full podcast':'Select full video');assert.equal(full.hidden,length>300);
 const max=300;
 assert.ok(find(workspace,n=>n.className==='youtube-clip-times').children.includes(full),'full source button sits on the timestamp row');
 assert.equal(find(workspace,n=>n.tagName==='select'),undefined,'no proficiency selector');
 const firstRange=Math.min(length,max);
 assert.ok(find(workspace,n=>n.type==='range'&&n.value===String(firstRange)));
 if(length>max){
  const slider=find(workspace,n=>n.type==='range'&&n.value===String(firstRange));
  slider.value=String(length);slider.oninput();
 }else full.onclick();
 const start=Math.max(0,length-max),end=length;
 await button('Tạo bài học').onclick();
 const ranges=()=>requests.map(b=>[b.start,b.end]);
 assert.deepEqual(ranges(),[[start,end]]);
 assert.ok(requests.every(b=>!('batch_id' in b)));
 if(source==='omny')assert.equal(requests[0].omny_asset,'asset');
 assert.equal(button('Stop after current segment'),undefined);
 if(fail){
  assert.equal(displayed.length,0);
  await button('Tạo bài học').onclick();
  assert.deepEqual(ranges(),[[start,end],[start,end]]);
 }
 assert.equal(displayed.length,1);
 assert.deepEqual([displayed[0].clip_start,displayed[0].clip_end],[start,end]);
}
(async()=>{await scenario('admin',211);await scenario('admin',300);await scenario('admin',550);await scenario('admin',211,true);await scenario('member',550);await scenario('member',300);await scenario('admin',300,false,'omny');await scenario('member',550,false,'omny');await scenario('member',300,true,'omny');console.log('Single-pass video and podcast: shared 5-minute cap, one full request, later segments and whole-range retry OK')})().catch(e=>{console.error(e);process.exitCode=1});
