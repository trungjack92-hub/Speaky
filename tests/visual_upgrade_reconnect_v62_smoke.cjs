const vm=require('vm'),fs=require('fs'),assert=require('assert');
const host={isConnected:true,children:[],append(...x){this.children.push(...x);}};
let timers=new Map(),next=0,calls=0,posts=0;
const id='a'.repeat(32),job={id:'job',status:'running',current:id};
const good={job,available:true,visual_pending:2,lesson_version:{status:'update'}};
const context={window:{SpeakyAuth:{role:()=> 'admin'}},el:(tag,text)=>({textContent:text,setAttribute(){}}),
 clearTimeout:n=>timers.delete(n),setTimeout:(fn,ms)=>{timers.set(++next,{fn,ms});return next;},
 speakyFetch:async(path,options)=>{if(options.method==='POST')posts++;calls++;if(calls===2)throw Error('Failed to fetch');return {ok:true,json:async()=>calls===3?{...good,job:{...job,status:'complete'}}:good};}};
vm.createContext(context);vm.runInContext(fs.readFileSync('static/smart-lesson-upgrade.js','utf8'),context);
async function tick(){let [n,t]=timers.entries().next().value;timers.delete(n);await t.fn();}
(async()=>{
 context.window.SpeakyLessonVersion.mountSingle(host,id,'vi',()=>{});
 await new Promise(setImmediate);
 assert.equal(host.children[0].disabled,true);assert.equal(timers.size,1);
 await tick();assert.equal(host.children[0].disabled,true);
 assert.match(host.children[1].textContent,/tự kết nối lại/);assert.equal(timers.size,1);
 await tick();assert.equal(host.children[0].disabled,false);assert.equal(posts,0);assert.equal(timers.size,0);
 console.log('V6.2 upgrade reconnect passed');
})().catch(e=>{console.error(e);process.exit(1);});
