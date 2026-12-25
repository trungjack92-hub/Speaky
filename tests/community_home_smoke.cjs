// Lightweight DOM contract and request tests; no browser/network required.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
class Element{
 constructor(tag){this.tagName=tag;this.children=[];this.attrs={};this.className='';this.value='';this.dataset={};this.hidden=false;this.ownText='';this.classList={toggle:(c,on)=>{let cls=this.className.split(' ').filter(x=>x&&x!==c);if(on)cls.push(c);this.className=cls.join(' ')}}}
 get isConnected(){return this===body||!!this.parentNode?.isConnected}
 get textContent(){return this.ownText+this.children.map(c=>c.textContent).join('')}
 set textContent(t){this.ownText=String(t);this.children=[]}
 append(...children){for(const c of children){c.parentNode=this;this.children.push(c)}}
 replaceChildren(...children){for(const c of this.children)c.parentNode=null;this.children=[];this.ownText='';this.append(...children)}
 setAttribute(k,v){this.attrs[k]=v}
 addEventListener(event,fn){this['on'+event]=fn}
 get options(){return this.children}
 showModal(){this.open=true}
 close(){this.open=false;this.onclose?.()}
 querySelector(sel){return sel==='dialog[open]'?this.children.find(c=>c.tagName==='dialog'&&c.open):null}
 contains(e){return this===e||this.children.some(c=>c.contains(e))}
 remove(){if(this.parentNode){this.parentNode.children=this.parentNode.children.filter(c=>c!==this);this.parentNode=null}}
}
function collect(root,cls){return (root.className.split(' ').includes(cls)?[root]:[]).concat(...root.children.map(c=>collect(c,cls)))}
const body=new Element('body'),host=new Element('div'),ids={};
for(const id of ['homeSearch','createMenu','createActions','speakyShell','communityChatHost','communityChatToggle']){ids[id]=new Element('div');body.append(ids[id])}
body.append(host);
global.document={createElement:t=>new Element(t),documentElement:{lang:'en'},getElementById:id=>ids[id],addEventListener(){},querySelector(){return null}};
global.location={origin:'https://speaky.example',search:'',pathname:'/'};
global.history={replaceState(){}};
const storage=new Map();global.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)};
let mounts=0,disposes=0,shared=[],opened=[],navigate=[],visibility=[];
global.window={SpeakyChatRoom:{mount(){mounts++},dispose(){disposes++},setVisible(v){visibility.push(v)},prepareShare(t){shared.push(t);return true}}};
const A='a'.repeat(32),B='b'.repeat(32);let items=[
 {id:A,title:'Coffee in Australia',kind:'YouTube',author:'Speaky Admin',topic:'Australian English',topics:['Australian English','Food & Drink'],published:2,opens:1,youtube_id:'abcdefghijk',duration:90},
 {id:B,title:'Office Talk',kind:'say',author:'Speaky Admin',topic:'Workplace',published:1,opens:9}
],calls=[];
global.fetch=async (url,options)=>{calls.push({url,options});const json=url.endsWith('/feed')?{items}:url.endsWith('/open')?{kind:'say',title:'Office Talk',data:{answer:'existing'}}:{ok:true};return {ok:true,json:async()=>json}};
global.confirm=()=>true;global.navigator={clipboard:{writeText:async()=>{}}};
vm.runInThisContext(fs.readFileSync('static/community-home.js','utf8'));
const home=window.SpeakyCommunityHome;
home.setup({navigate(t){navigate.push(t);return true},open(l,id){opened.push([l,id])}});
const wait=()=>new Promise(r=>setTimeout(r,0));
(async()=>{
 home.mount(host,'en');await wait();
 assert.equal(mounts,1);
 assert.equal(collect(host,'home-lesson-card').length,2);
 const filter=name=>collect(host,'home-filter').find(b=>b.textContent===name).onclick();
 filter('Popular');assert.equal(collect(host,'home-card-title')[0].textContent,'Office Talk');
 filter('Workplace');assert.equal(collect(host,'home-lesson-card').length,1);
 filter('Food & Drink');assert.equal(collect(host,'home-card-title')[0].textContent,'Coffee in Australia');
 filter('Workplace');
 ids.homeSearch.value='coffee';ids.homeSearch.oninput();assert.equal(collect(host,'home-lesson-card').length,0);
 ids.homeSearch.value='';filter('All');filter('For you');assert.equal(collect(host,'home-lesson-card').length,2);
 collect(host,'home-icon-btn').find(b=>b.attrs['aria-label']==='Save bookmark').onclick();filter('Saved');
 assert.equal(collect(host,'home-lesson-card').length,1);
 filter('For you');
 await collect(host,'home-icon-btn').find(b=>b.attrs['aria-label']==='Share lesson').onclick();
 assert.match(shared[0],/https:\/\/speaky.example\/\?lesson=/);
 assert.equal(calls.filter(x=>x.url.includes('/api/chat')).length,0);
 ids.communityChatToggle.onclick();assert.equal(disposes,0);assert.equal(ids.communityChatHost.hidden,true);
 ids.communityChatToggle.onclick();assert.equal(mounts,1);assert.deepEqual(visibility,[false,true]);
 filter('Workplace');await collect(host,'home-card-title')[0].onclick();assert.deepEqual(opened[0][1],B);
 assert.equal(calls.filter(x=>x.url.endsWith('/open')).length,1);
 home.dispose();
 items=[];host.replaceChildren(new Element('youtube'));home.mount(host,'en');await wait();assert.equal(collect(host,'home-lesson-card').length,0);assert.equal(mounts,1);assert.equal(disposes,0);
 // No fake cards, even on empty feed. Explicit publishing is required.
 assert.equal(collect(host,'home-empty').length,1);
 assert.equal(calls.filter(x=>x.url.endsWith('/publish')).length,0);
 home.dispose();
 // Direct publication from the History panel: selected video only, explicit consent.
 host.replaceChildren();
 await home.publishFromHistory(host,{id:A,kind:'YouTube',title:'Original Video Title',topics:['News','Technology']});
 const dialog=collect(host,'home-dialog')[0],form=collect(dialog,'home-publish-form')[0];
 const select=form.children[3].children[0],consent=collect(form,'home-publish-consent')[0].children[0];
 assert.equal(select.value,A);
 await form.onsubmit({preventDefault(){}});assert.equal(calls.filter(x=>x.url.endsWith('/publish')).length,0);
 consent.checked=true;await form.onsubmit({preventDefault(){}});
 const posted=calls.filter(x=>x.url.endsWith('/publish'));assert.equal(posted.length,1);
 assert.equal(JSON.parse(posted[0].options.body).id,A);
 assert.deepEqual(JSON.parse(posted[0].options.body).topics,['News','Technology']);
 assert.equal(collect(form,'home-dialog-status')[0].textContent,'Published to Home.');
 dialog.close();
 console.log('Home smoke: live feed, sort, filter/search, bookmarks, share draft, open stored lesson, persistent chat across Home/lesson changes and collapse, empty feed OK');
})().catch(e=>{console.error(e);process.exitCode=1});
