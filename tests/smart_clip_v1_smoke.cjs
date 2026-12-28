const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
class Element{
 constructor(tag,text,cls){this.tag=tag;this.textContent=text??'';this.cls=cls;this.children=[];this.style={setProperty(){}};this.classList={add(){},remove(){}};this.dataset={};this.isConnected=true;this.value='';}
 append(...children){this.children.push(...children)}
 replaceChildren(...children){this.children=children}
 setAttribute(){}
 querySelector(){return null}
 get firstElementChild(){return this.children[0]}
}
const source=fs.readFileSync('static/script.js','utf8');
const fragment=source.slice(source.indexOf('function showYouTube('),source.indexOf('function youtubeClipURL('));
function fixture(duration=240,source='omny'){
 const host=new Element('main');let resolver;const calls=[];
 const ctx=vm.createContext({
  el:(...args)=>new Element(...args),$:id=>id==='workspace'?host:null,lang:'vi',busy:false,
  window:{SpeakyAuth:{role:()=> 'admin'},SpeakyListeningLab:{dispose(){}}},
  document:{querySelector(){return null}},
  youtubeClipURL:()=>'',youtubeController:async()=>({duration:()=>duration,play(){}}),
  showResults(){},setTimeout,
  speakyFetch:async(path,options)=>{
   calls.push({path,body:JSON.parse(options.body)});
   if(path.includes('/timeline'))return {ok:true,json:async()=>source==='omny'?{media_source:'omny',omny_asset:'asset',end:duration,audio_url:'/audio'}:{youtube_id:'abcdefghijk',timeline_source:'youtube_player'}};
   if(path==='/api/smart-clip')return new Promise(resolve=>{resolver=resolve});
   throw Error('Unexpected paid lesson call');
  }
 });
 vm.runInContext(fragment,ctx);
 ctx.showYouTube();
 const panel=host.children[0],row=panel.children[1],picker=panel.children[2];
 const [input,load]=row.children;
 const [heading,notice,smart,timeline,scale,times,actions]=picker.children;
 const [button,note]=smart.children,[first,last]=timeline.children;
 input.value=source==='omny'?'https://omny.fm/shows/show/ep':'https://www.youtube.com/watch?v=abcdefghijk';
 return {load,input,button,note,first,last,go:actions.children[1],full:times.children[3],calls,
         complete:data=>resolver({ok:true,json:async()=>data}),
         fail:()=>resolver({ok:false,json:async()=>({detail:'Provider unavailable'})})};
}
const flush=()=>new Promise(setImmediate);
(async()=>{
 const f=fixture();
 await f.load.onclick();assert.equal(f.first.value,'0');assert.equal(f.last.value,'60');assert.equal(f.go.disabled,true);
 assert.equal(f.calls[1].path,'/api/smart-clip');assert.equal(f.calls[1].body.omny_asset,'asset');
 f.complete({start:55,end:115,duration:240,method:'full',reason:'Main idea'});await flush();
 assert.equal(f.first.value,'55');assert.equal(f.last.value,'115');assert.equal(f.go.disabled,false);assert.match(f.note.textContent,/Main idea/);assert.equal(f.calls.length,2);
 const manual=fixture();await manual.load.onclick();manual.last.value='90';manual.last.oninput();
 manual.complete({start:55,end:115,duration:240,method:'full'});await flush();
 assert.equal(manual.first.value,'0');assert.equal(manual.last.value,'90');assert.equal(manual.go.disabled,false);
 manual.full.onclick();assert.equal(manual.last.value,'240');
 const fail=fixture();await fail.load.onclick();fail.fail();await flush();assert.equal(fail.last.value,'60');assert.match(fail.note.textContent,/thủ công/);
 const short=fixture(42);await short.load.onclick();assert.equal(short.last.value,'42');assert.equal(short.calls.length,1);
 const yt=fixture(420,'youtube');await yt.load.onclick();assert.equal(yt.calls[1].body.duration,420);assert(!('omny_asset' in yt.calls[1].body));
 yt.complete({start:330,end:390,duration:420,method:'sampled'});await flush();assert.equal(yt.first.value,'330');assert.match(yt.note.textContent,/3 vùng/);
 const stale=fixture();await stale.load.onclick();stale.input.value='https://omny.fm/shows/show/another';stale.input.oninput();
 stale.complete({start:55,end:115,duration:240,method:'full'});await flush();assert.equal(stale.first.value,'0');assert.equal(stale.note.textContent,'');
 console.log('Smart Clip default, both media, manual/full selection, stale response, short source, provider failure passed.');
})().catch(e=>{console.error(e);process.exit(1)});
