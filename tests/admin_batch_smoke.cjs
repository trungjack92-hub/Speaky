// Execute the real YouTube view logic with an offline DOM and mocked provider.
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
async function scenario(role,fail=false){
 const workspace=new Element('div');const requests=[];
 const context={window:{SpeakyAuth:{role:()=>role}},document:{querySelector:()=>null},$:id=>id==='workspace'?workspace:null,el:(a,b,c)=>new Element(a,b,c),
   localStorage:{getItem:()=>null},busy:false,lang:'en',confirm:()=>true,youtubeClipURL:()=>'',youtubeController:async()=>({duration:()=>550}),showResults(){},
   speakyFetch:async(path,opt)=>{const body=JSON.parse(opt.body);if(path.includes('timeline'))return {ok:true,json:async()=>({media_source:'youtube',youtube_id:'abcdefghijk',end:550})};
    requests.push([body.start,body.end]);if(fail&&requests.length===2)return {ok:false,json:async()=>({detail:'mock failure'})};
    return {ok:true,json:async()=>({youtube_id:'abcdefghijk',clip_start:body.start,clip_end:body.end,segments:[]})}
   }};
 vm.createContext(context);vm.runInContext(view+'\nshowYouTube()',context);
 const button=text=>find(workspace,n=>n.tagName==='button'&&n.textContent===text);
 const url=find(workspace,n=>n.type==='url');url.value='https://www.youtube.com/watch?v=abcdefghijk';await button('Tải thời lượng').onclick();
 const full=button('Select full video');assert.equal(full.hidden,role!=='admin');
 if(role==='admin')full.onclick();else {
  const slider=find(workspace,n=>n.type==='range'&&n.value==='180');slider.value='550';slider.oninput();
 }
 await button('Tạo bài học').onclick();
 if(role==='member')assert.deepEqual(requests,[[370,550]]);
 else if(fail){assert.deepEqual(requests,[[0,180],[180,360]]);assert.ok(find(workspace,n=>n.type==='text'&&n.value==='03:00'));}
 else assert.deepEqual(requests,[[0,180],[180,360],[360,540],[540,550]]);
}
(async()=>{await scenario('admin');await scenario('member');await scenario('admin',true);console.log('Admin batch: unbounded selection, 180-second chunks, member limit, resume after error OK')})().catch(e=>{console.error(e);process.exitCode=1});
