const assert=require('node:assert/strict');
class Node{
 constructor(tag,text,cls){this.tag=tag;this.textContent=text??'';this.className=cls||'';this.children=[];this.isConnected=true;}
 setAttribute(){}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=nodes;}
}
global.window={};
global.el=(...args)=>new Node(...args);
require('../static/smart-lesson-upgrade.js');
const version={lesson_code:'ABC123DEF',data_version:'000000000',release_code:'000000002',target_version:'000000002',status:'update',components:{captions:{version:'000000001',target:'000000001',status:'ready'},vocabulary:{version:'000000000',target:'000000002',status:'update'}}};
const host=new Node('div');
window.SpeakyLessonVersion.render(host,version,'vi');
assert.match(host.children[0].textContent,/ABC123DEF.*000000000/);
assert.equal(host.children[1].textContent,'Cần nâng cấp');
assert.match(host.children[2].children[0].textContent,/000000002/);
assert.match(host.children[2].children[2].children[1].textContent,/000000000 \/ 000000002/);
window.SpeakyLessonVersion.render(host,{...version,data_version:'000000002',status:'current'},'en',true);
assert.equal(host.children.length,2);
assert.equal(host.children[1].textContent,'Current');
assert.match(host.children[0].textContent,/ABC123DEF.*000000002/);
console.log('Lesson version: stable nine-character ID, legacy/current data code, release and component checks');

// Single lesson: read metadata without AI, use only its stable storage ID,
// reflect the result in place, and do not issue another job after it is current.
(async()=>{
 const key='a'.repeat(32),calls=[],updates=[];
 let role='member',current=false;
 window.SpeakyAuth={role:()=>role};
 global.confirm=()=>true;
 global.speakyFetch=async(path,options)=>{
   calls.push({path,options});
   if(options?.method==='POST'){current=true;return {ok:true,json:async()=>({id:'job1',status:'complete'})};}
   return {ok:true,json:async()=>({available:!current,pending:current?0:1,vocabulary:[],lesson_version:{...version,data_version:current?'000000002':'000000000',status:current?'current':'update'},job:current?{id:'job1',status:'complete',errors:[]}:null})};
 };
 const flush=()=>new Promise(resolve=>setImmediate(resolve));
 const privateHost=new Node('div');
 window.SpeakyLessonVersion.mountSingle(privateHost,key,'vi',()=>{});
 assert.equal(privateHost.children.length,0);assert.equal(calls.length,0);
 role='admin';
 const action=new Node('div');
 window.SpeakyLessonVersion.mountSingle(action,key,'vi',r=>updates.push(r));
 await flush();
 assert.equal(calls.length,1);
 const button=action.children[0];
 assert.equal(button.disabled,false);
 await button.onclick();
 const posts=calls.filter(x=>x.options?.method==='POST');
 assert.equal(posts.length,1);
 assert.deepEqual(JSON.parse(posts[0].options.body),{ids:[key],lang:'vi'});
 assert.equal(updates.at(-1).lesson_version.data_version,'000000002');
 assert.match(action.children[1].textContent,/Đã cập nhật/);
 await button.onclick();
 assert.equal(calls.filter(x=>x.options?.method==='POST').length,1);
 console.log('Single-lesson upgrade: admin-only, explicit one-ID POST, immediate version feedback and no duplicate AI jobs');
})().catch(e=>{console.error(e);process.exitCode=1;});
