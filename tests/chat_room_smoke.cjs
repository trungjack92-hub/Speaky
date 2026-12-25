// Offline DOM-contract smoke test in Node; does not claim real-browser layout validation.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
class Element {
  constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.events={};this.attrs={};this.style={};this.value='';this.hidden=false;this.scrollTop=0;this.scrollHeight=400;this.clientHeight=400;this.className='';this.ownText='';this.disabled=false;this.classList={
    add:n=>{if(!this.className.split(' ').includes(n))this.className+=' '+n},
    remove:n=>{this.className=this.className.split(' ').filter(c=>c!==n).join(' ')},
    toggle:(n,v)=>v?this.classList.add(n):this.classList.remove(n)
  }}
  get isConnected(){return this===host||!!this.parentNode?.isConnected}
  get childElementCount(){return this.children.length}
  set textContent(v){this.ownText=String(v);this.replaceChildren()}
  get textContent(){return this.ownText+this.children.map(c=>c.textContent).join('')}
  append(...nodes){for(const n of nodes){if(typeof n==='string'){const t=new Element('#text');t.textContent=n;this.append(t);continue}n.parentNode=this;this.children.push(n)}}
  prepend(n){n.parentNode=this;this.children.unshift(n)}
  replaceChildren(...nodes){for(const c of this.children)c.parentNode=null;this.children=[];if(nodes.length)this.ownText='';this.append(...nodes)}
  remove(){if(this.parentNode){this.parentNode.children=this.parentNode.children.filter(x=>x!==this);this.parentNode=null}}
  setAttribute(k,v){this.attrs[k]=v}
  addEventListener(k,fn){(this.events[k]??=[]).push(fn)}
  contains(child){return this===child||this.children.some(c=>c.contains(child))}
  focus(){}
  getBoundingClientRect(){return {left:10,bottom:40,width:180,height:140}}
  querySelector(q){return locate(this,c=>c.tagName===q.toUpperCase()||q[0]==='.'&&c.className.split(' ').includes(q.slice(1)))}
  querySelectorAll(q){return collect(this,c=>q[0]==='.'&&c.className.split(' ').includes(q.slice(1)))}
  fire(k,extra={}){for(const fn of this.events[k]||[])fn({preventDefault(){},currentTarget:this,target:this,...extra})}
  requestSubmit(){this.fire('submit')}
  showModal(){this.open=true}
  close(){this.open=false;this.fire('close')}
}
function locate(root,fn){if(fn(root))return root;for(const child of root.children){const hit=locate(child,fn);if(hit)return hit}return null}
function collect(root,fn){return (fn(root)?[root]:[]).concat(...root.children.map(c=>collect(c,fn)))}
const host=new Element('section');
const doc={createElement:t=>new Element(t),createTextNode:t=>{const e=new Element('#text');e.textContent=t;return e},createElementNS:(_,t)=>new Element(t),hidden:false,addEventListener(){},removeEventListener(){},querySelector(){return null}};
global.document=doc;global.window={getSelection:()=>null,addEventListener(){},removeEventListener(){},innerWidth:1200,innerHeight:800};
let reloads=0;global.location={origin:'https://speaky.example',reload(){reloads++}};global.navigator={}; // standalone test process
const prefs=new Map();global.localStorage={getItem:k=>prefs.get(k)||null,setItem:(k,v)=>prefs.set(k,v)};
let observeCount=0,disconnectCount=0;
global.IntersectionObserver=class {constructor(cb){this.cb=cb}observe(target){observeCount++;this.cb([{target,isIntersecting:true}])}disconnect(){disconnectCount++}};
const base={id:'448E0369-3CC2-4846-97ED-F9FDFED0B7F2',name:'Mia',points:490,text:'<img src=x onerror=alert(1)>',replyTo:null,markedHelpful:false,myReaction:null,reactionCounts:{heart:2}};
const tierCases=[[0,'explorer'],[99,'explorer'],[100,'active'],[499,'active'],[500,'contributor'],[1499,'contributor'],[1500,'mentor'],[4999,'mentor'],[5000,'ambassador'],[9999,'ambassador'],[10000,'legend'],[12500,'legend']];
const calls=[];let fail=false,sessionFail=false,authenticated=true,feed=[base,...tierCases.map(([points],i)=>({...base,id:crypto.randomUUID().toUpperCase(),name:'Member '+i,points,text:'Rank '+points,markedHelpful:true}))];
global.fetch=async(url,options)=>{
  const path=url==='/api/auth/admin-login'?'auth-admin':url.split('/api/chat/')[1],body=options.body?JSON.parse(options.body):undefined;
  calls.push({path,body});
  if(path==='session')return sessionFail?result({detail:'Temporary connection issue'},503):result({authenticated,name:authenticated?'Jack':null});
  if(path==='public-messages'&&!body)return result(feed.map(x=>({...x,markedHelpful:null,myReaction:null})));
  if(path==='auth-admin'&&body)return result({authenticated:true,role:'admin'});
  if(path==='admin-session'&&body){authenticated=true;return result({authenticated:true,name:'Jack'})}
  if(path==='login'&&body){authenticated=true;return result({authenticated:true,name:'Jack'})}
  if(path==='messages'&&!body)return result(feed);
  if(path==='messages'&&body){if(fail)return result({detail:'Offline'},503);feed=[...feed,{...base,id:body.id,name:'Jack',text:body.text,points:42,markedHelpful:null}];return result({ok:true})}
  if(path==='helpful'){feed=feed.map(x=>x.id===body.id?{...x,points:x.points+10,markedHelpful:true}:x);return result({ok:true})}
  if(path==='logout'){authenticated=false;return result({ok:true})}
  throw Error('Unexpected path '+path)
};
function result(data,status=200){return {ok:status===200,status,json:async()=>data}}
const wait=()=>new Promise(r=>setTimeout(r,35));
const find=cls=>locate(host,c=>c.className.split(' ').includes(cls));
vm.runInThisContext(fs.readFileSync('static/chat-room.js','utf8'),{filename:'static/chat-room.js'});
(async()=>{
  try{
    window.SpeakyChatRoom.mount(host,'en');await wait();
    assert.ok(find('cr-chat'));assert.equal(find('cr-message-text').textContent,base.text);
    assert.equal(find('cr-ranks'),null);
    const initialRoot=find('cr-root'),initialField=find('cr-input'),sessionCalls=calls.filter(x=>x.path==='session').length;
    initialField.value='Draft survives navigation';initialField.fire('input');
    window.SpeakyChatRoom.mount(host,'en'); // idempotent on the same persistent host
    window.SpeakyChatRoom.setVisible(false);window.SpeakyChatRoom.setVisible(true);await wait();
    window.SpeakyChatRoom.setLocale('vi');window.SpeakyChatRoom.setLocale('en');
    assert.equal(find('cr-root'),initialRoot);assert.equal(find('cr-input'),initialField);
    assert.equal(initialField.value,'Draft survives navigation');assert.equal(calls.filter(x=>x.path==='session').length,sessionCalls);
    initialField.value='';initialField.fire('input');

    const rows=collect(host,c=>c.className.split(' ').includes('cr-message'));
    const classes=c=>c.className.split(' ');
    assert.equal(rows.length,tierCases.length+1);
    assert.equal(collect(host,c=>c.tagName==='IMG').length,0,'no shield images');
    for(let i=0;i<tierCases.length;i++){
      const row=rows[i+1],plates=collect(row,c=>classes(c).includes('cr-np'));
      assert.equal(plates.length,1);assert.ok(classes(plates[0]).includes('cr-np-'+tierCases[i][1]));
      assert.equal(plates[0].textContent,'Member '+i);
    }
    const plate=collect(rows[0],c=>classes(c).includes('cr-np'))[0];
    assert.ok(classes(plate).includes('cr-np-active'));
    plate.fire('click');assert.match(find('cr-ranks').textContent,/490 CP/);
    assert.ok(find('cr-np-large'));assert.equal(collect(find('cr-ranks'),c=>c.tagName==='IMG').length,0);
    assert.equal(collect(find('cr-ranks'),c=>classes(c).includes('cr-np-mini')).length,6);
    const motion=find('cr-motion-toggle');motion.fire('click');assert.equal(prefs.get('speaky.chat.nameplate.pause.v1'),'1');assert.ok(classes(find('cr-root')).includes('cr-np-paused'));motion.fire('click');
    assert.equal(prefs.get('speaky.chat.nameplate.pause.v1'),'0');assert.ok(!classes(find('cr-root')).includes('cr-np-paused'));
    assert.ok(observeCount>0&&disconnectCount>0);
    find('cr-close').fire('click');assert.equal(find('cr-ranks'),null);
    const helpful=find('cr-helpful');helpful.fire('click');await wait();
    assert.deepEqual(calls.find(x=>x.path==='helpful').body,{id:base.id});
    assert.ok(find('cr-helpful').disabled);
    const updated=collect(host,c=>classes(c).includes('cr-message'))[0];
    const upgraded=collect(updated,c=>classes(c).includes('cr-np'))[0];
    assert.ok(classes(upgraded).includes('cr-np-contributor'),'server returned 500 CP, rank auto-upgraded');
    upgraded.fire('click');assert.match(find('cr-ranks').textContent,/500 CP/);
    find('cr-motion-toggle').fire('click');assert.equal(prefs.get('speaky.chat.nameplate.pause.v1'),'1');
    find('cr-close').fire('click');
    const input=find('cr-input');assert.equal(window.SpeakyChatRoom.prepareShare('Lesson\nhttps://speaky.example/?lesson='+'a'.repeat(32)),true);assert.match(input.value,/Lesson/);assert.equal(calls.filter(x=>x.path==='messages'&&x.body).length,0);input.value='Test reply';input.fire('input');assert.equal(find('cr-send').disabled,false);
    fail=true;find('cr-composer').fire('submit');await wait();
    assert.equal(input.value,'Test reply');const first=calls.filter(x=>x.path==='messages'&&x.body).at(-1).body;
    fail=false;find('cr-composer').fire('submit');await wait();
    const second=calls.filter(x=>x.path==='messages'&&x.body).at(-1).body;
    assert.equal(first.id,second.id);assert.equal(input.value,'');assert.ok(find('cr-own'));
    window.SpeakyChatRoom.dispose();
    window.SpeakyChatRoom.mount(host,'en');await wait();assert.ok(classes(find('cr-root')).includes('cr-np-paused'),'pause preference survived remount');
    window.SpeakyChatRoom.dispose();
    sessionFail=true;window.SpeakyChatRoom.mount(host,'en');await wait();assert.ok(find('cr-session-retry'));assert.equal(find('cr-auth-form'),null);
    sessionFail=false;find('cr-primary').fire('click');await wait();assert.ok(find('cr-chat'));assert.equal(find('cr-auth-form'),null);
    window.SpeakyChatRoom.dispose();
    authenticated=false;window.SpeakyChatRoom.mount(host,'vi');await wait();assert.ok(find('cr-auth'));assert.equal(find('cr-feed'),null);
    // Public mode: live feed precedes login, no member history request or mutation.
    window.SpeakyChatRoom.dispose();window.SpeakyAuth={public:()=>true,role:()=>authenticated?'member':'guest',changed(){}};
    const before=calls.length;
    window.SpeakyChatRoom.mount(host,'en');await wait();
    assert.ok(find('cr-feed'));assert.ok(find('cr-message-text'));assert.equal(find('cr-auth-form'),null);assert.equal(find('cr-input'),null);
    assert.ok(calls.slice(before).some(x=>x.path==='public-messages'));assert.ok(!calls.slice(before).some(x=>x.path==='messages'));
    const guestFeed=find('cr-feed');find('cr-guest-join').fire('click');assert.ok(find('cr-auth-dialog'));assert.equal(find('cr-feed'),guestFeed);
    find('cr-auth-dismiss').fire('click');assert.equal(find('cr-auth-dialog'),null);assert.equal(find('cr-feed'),guestFeed);
    find('cr-action').fire('click');assert.ok(find('cr-auth-form'));
    find('cr-auth-dismiss').fire('click');assert.ok(!calls.slice(before).some(x=>x.body));
    window.SpeakyChatRoom.requestLogin();assert.ok(find('cr-auth-form'));
    find('cr-auth-form').fire('submit');await wait();
    assert.ok(find('cr-input'));assert.equal(find('cr-auth-dialog'),null);
    window.SpeakyChatRoom.dispose();authenticated=false;
    window.SpeakyAuth={public:()=>true,role:()=> 'guest',changed(){}};
    window.SpeakyChatRoom.mount(host,'en');await wait();find('cr-guest-join').fire('click');
    const username=locate(find('cr-auth-form'),e=>e.name==='email');
    assert.equal(username.type,'text','username must not be blocked by HTML email validation');
    username.value='jackn';locate(find('cr-auth-form'),e=>e.name==='password').value='test-password-only';
    const loginStart=calls.length;
    find('cr-auth-form').fire('submit');await wait();
    assert.deepEqual(calls.slice(loginStart).find(c=>c.path==='auth-admin').body,{username:'jackn',password:'test-password-only'});
    assert.ok(!calls.slice(loginStart).some(c=>c.path==='login'));assert.equal(reloads,1);
    window.SpeakyChatRoom.dispose();authenticated=false;
    window.SpeakyAuth={public:()=>true,role:()=> 'admin',adminChatLinked:()=>true};
    feed.push({...base,id:crypto.randomUUID(),name:'Jack',points:10,isAdmin:true,text:'Verified admin message'});
    feed.push({...base,id:crypto.randomUUID(),name:'Admin',points:0,isAdmin:false,text:'Ordinary member'});
    feed.push({...base,id:crypto.randomUUID(),name:'Alex [AI]',points:0,isAI:true,text:'AI greeting',markedHelpful:null});
    feed.push({...base,id:crypto.randomUUID(),name:'Leo [AI]',points:0,isAI:true,text:'Leo lesson chat',markedHelpful:null});
    const connectStart=calls.length;
    window.SpeakyChatRoom.mount(host,'en');await wait();
    assert.ok(calls.slice(connectStart).some(c=>c.path==='admin-session'));assert.ok(find('cr-input'));
    const aiRow=collect(host,c=>c.className.split(' ').includes('cr-message')).find(r=>r.textContent.includes('AI greeting'));
    assert.ok(aiRow.querySelector('.cr-ai-nameplate'));assert.equal(aiRow.querySelector('.cr-np'),null);assert.equal(aiRow.querySelector('.cr-helpful'),null);
    assert.equal(aiRow.querySelector('.cr-ai-nameplate').textContent,'Alex');
    const leoRow=collect(host,c=>c.className.split(' ').includes('cr-message')).find(r=>r.textContent.includes('Leo lesson chat'));
    const leoPlate=leoRow.querySelector('.cr-np-ambassador');
    assert.ok(leoPlate);assert.equal(leoPlate.textContent,'Leo');assert.equal(leoRow.querySelector('.cr-helpful'),null);
    assert.match(find('cr-ai-disclosure').textContent,/AI companions/);
    assert.equal(find('cr-auth-form'),null);
    const adminPlate=collect(find('cr-feed'),e=>classes(e).includes('cr-np-admin'));
    assert.equal(adminPlate.length,1);assert.equal(adminPlate[0].textContent,'Admin');
    assert.equal(find('cr-account').querySelector('.cr-np-admin').textContent,'Admin');
    adminPlate[0].fire('click');assert.match(find('cr-ranks').textContent,/10 CP/);
    assert.equal(find('cr-np-large').textContent,'Admin');assert.ok(find('cr-admin-role'));
    assert.equal(collect(find('cr-ranks'),c=>classes(c).includes('cr-np-mini')).length,6);
    window.SpeakyChatRoom.dispose();authenticated=false;
    window.SpeakyAuth={public:()=>true,role:()=> 'guest'};
    window.SpeakyChatRoom.mount(host,'en');await wait();
    assert.equal(collect(find('cr-feed'),e=>classes(e).includes('cr-np-admin')).length,1);
    assert.equal(find('cr-input'),null);
    console.log('Frontend smoke: existing chat and CP, public feed, guest read-only, member and admin username login, automatic mapped chat session OK');
  }finally{window.SpeakyChatRoom.dispose()}
})().catch(e=>{console.error(e);process.exitCode=1});
