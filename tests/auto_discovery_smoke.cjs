// Actual discovery shelf contract: guest read-only, admin selects, no automatic AI.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
class E{
 constructor(tag){this.tagName=tag;this.children=[];this.className='';this.hidden=false;this.disabled=false;this.text='';this.isConnected=true;this.classList={toggle:(k,on)=>{if(on)this.className+=' '+k;}}}
 set textContent(t){this.text=String(t);this.children=[]}get textContent(){return this.text+this.children.map(c=>c.textContent).join('')}
 append(...children){this.children.push(...children)}replaceChildren(...children){this.children=children;this.text=''}setAttribute(){}
}
const find=(root,p)=>p(root)?root:root.children.map(x=>find(x,p)).find(Boolean);
const all=(root,p)=>[...(p(root)?[root]:[]),...root.children.flatMap(x=>all(x,p))];
const vid='abcdefghijk',key='b'.repeat(32),calls=[],opened=[],prepared=[];
let role='guest',existing=false,publication=null;
const now=Date.now()/1000;
const items=Array.from({length:6},(_,i)=>({video_id:i===0?vid:'a'+String(i).padStart(10,'0'),title:'Original '+i,channel:'Channel',duration:300,views:1000}));
const payload={configured:true,categories:[{name:'News',updated_at:now,items},{name:'Sports',updated_at:now,items:[{...items[0],title:'Original sports'}]}],next_refresh:now+43200};
const ctx={window:{SpeakyAuth:{role:()=>role}},document:{createElement:tag=>new E(tag)},AbortController,Intl,Date,setTimeout:()=>1,clearTimeout(){},
 fetch:async(path,options)=>{calls.push({path,options});return {ok:true,json:async()=>path==='/api/discovery'?payload:path.startsWith('/api/history/')?{kind:'YouTube',data:{history_id:key}}:existing?{history_id:key}:{url:'https://www.youtube.com/watch?v='+vid,topic:'News'}}}};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('static/auto-discovery.js','utf8'),ctx);
const api=ctx.window.SpeakyAutoDiscovery,callbacks={open:(x,id)=>opened.push(id),prepare:x=>prepared.push(x),publication:()=>publication,openPublished:id=>opened.push(id)};
const flush=()=>new Promise(resolve=>setImmediate(resolve));
(async()=>{
 let host=new E('section');api.mount(host,'en',callbacks);await flush();
 assert.equal(all(host,x=>x.className==='discovery-card').length,5);
 assert.ok(find(host,x=>x.tagName==='a'&&x.textContent==='Original 0'));
 assert.equal(find(host,x=>x.tagName==='button'&&x.textContent==='Select video'),undefined);
 assert.equal(calls.length,1);
 find(host,x=>x.tagName==='button'&&x.textContent==='Sports').onclick();
 assert.equal(all(host,x=>x.className==='discovery-card').length,1);
 assert.ok(host.textContent.includes('Original sports'));
 find(host,x=>x.tagName==='button'&&x.textContent==='News').onclick();
 api.dispose();
 role='admin';host=new E('section');api.mount(host,'en',callbacks);await flush();
 await find(host,x=>x.tagName==='button'&&x.textContent==='Select video').onclick();
 assert.equal(prepared[0].url,'https://www.youtube.com/watch?v='+vid);
 assert.equal(prepared[0].topic,'News');
 assert.deepEqual(JSON.parse(calls.at(-1).options.body),{video_id:vid,topic:'News'});
 existing=true;
 await find(host,x=>x.tagName==='button'&&x.textContent==='Select video').onclick();
 assert.deepEqual(opened,[key]);
 assert.equal(calls.at(-1).path,'/api/history/'+key);
 assert.equal(calls.filter(c=>c.path==='/api/youtube'||c.path.includes('video-jobs')).length,0);
 api.dispose();
 role='guest';publication=key;host=new E('section');api.mount(host,'vi',callbacks);await flush();
 find(host,x=>x.tagName==='button'&&x.textContent==='Mở bài học').onclick();
 assert.deepEqual(opened,[key,key]);
 api.dispose();
 console.log('Auto Discovery: max five per topic, original titles, role-specific controls, existing lesson reuse, no automatic analysis');
})().catch(e=>{console.error(e);process.exitCode=1});
