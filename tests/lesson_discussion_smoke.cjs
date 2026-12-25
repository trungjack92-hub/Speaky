const assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
class E{
 constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.className='';this.value='';this.attrs={};this.hidden=false;this.classList={add:c=>{this.className+=' '+c}}}
 get isConnected(){return this===body||!!this.parent?.isConnected}
 set textContent(x){this.text=String(x);this.children=[]}
 get textContent(){return (this.text||'')+this.children.map(c=>c.textContent).join('')}
 append(...xs){for(const x of xs){x.parent=this;this.children.push(x)}}
 replaceChildren(...xs){for(const c of this.children)c.parent=null;this.children=[];this.text='';this.append(...xs)}
 setAttribute(k,v){this.attrs[k]=v}
 addEventListener(k,f){this['on'+k]=f}
 dispatchEvent(e){this['on'+e.type]?.(e)}
 remove(){if(this.parent){this.parent.children=this.parent.children.filter(c=>c!==this);this.parent=null}}
 querySelector(s){return this.children.find(c=>c.className.split(' ').includes(s.replace(':scope > .','').replace(/^\./,'')))||null}
 focus(){}
 scrollIntoView(){}
}
const body=new E('body'),out=new E('section'),tabs=new E('nav'),panel=new E('div');body.append(out);out.append(tabs,panel);
global.document={createElement:t=>new E(t),documentElement:{lang:'en'},querySelector:()=>null};
let role='member',login=0,requests=[],nameplates=0;
global.window={SpeakyAuth:{public:()=>true,role:()=>role,require:()=>{login++;return role!=='guest'}},SpeakyCommunityHome:{focusChatLogin(){login++}},SpeakyChatRoom:{discussionNameplate(points,name){nameplates++;const x=new E('span');x.textContent=name+' '+points;return x}}};
const id='a'.repeat(32),comment='b'.repeat(32),child='c'.repeat(32);
const items=[{id:comment,parent:null,text:'It was a useful lesson.',created:1,name:'Admin',points:500,helpful:2,isAdmin:true},{id:child,parent:comment,text:'I agree.',created:2,name:'Mia',points:340,helpful:0}];
global.fetch=async(url,options)=>{requests.push([url,options]);return {ok:true,json:async()=>url.includes('/local/')?{publication:id}:options.method==='POST'?{ok:true}:{items,canPost:role==='member'}}};
vm.runInThisContext(fs.readFileSync('static/lesson-discussion.js','utf8'));
const wait=()=>new Promise(r=>setTimeout(r,0));
const collect=(el,c)=>[...(el.className.split(' ').includes(c)?[el]:[]),...el.children.flatMap(x=>collect(x,c))];
(async()=>{
 const root=window.SpeakyDiscussion.mount(out,{localId:id});await wait();
 assert.equal(out.children[2],root);
 assert.equal(collect(root,'ld-comment').length,2);
 assert.equal(collect(root,'ld-thread').length,1);
 assert.equal(nameplates,2);
 const field=collect(root,'ld-field')[0];field.value='Persistent draft';
 // Re-render the active learning tab, not the result container.
 panel.replaceChildren(new E('article'));assert.equal(out.children[2],root);assert.equal(field.value,'Persistent draft');
 const reply=collect(root,'ld-action').find(x=>x.textContent.includes('Reply'));reply.onclick();
 assert.match(collect(root,'ld-replying')[0].textContent,/Admin/);
 await collect(root,'ld-composer')[0].onsubmit({preventDefault(){}});await wait();
 const sent=requests.find(x=>x[1].method==='POST');
 assert.equal(JSON.parse(sent[1].body).parent,comment);
 assert.equal(JSON.parse(sent[1].body).text,'Persistent draft');
 role='guest';const guestHost=new E('section');body.append(guestHost);
 const guest=window.SpeakyDiscussion.mount(guestHost,{publicationId:id});await wait();
 assert.equal(collect(guest,'ld-comment').length,2);
 assert.equal(collect(guest,'ld-field')[0].readOnly,true);
 await collect(guest,'ld-composer')[0].onsubmit({preventDefault(){}});assert.equal(login,1);
 assert.equal(requests.filter(x=>x[1].method==='POST').length,1);
 console.log('Discussion smoke: always below tab panel, nested reply, persistent draft, shared nameplate, guest reads and sign-in gate OK');
})().catch(e=>{console.error(e);process.exitCode=1});
