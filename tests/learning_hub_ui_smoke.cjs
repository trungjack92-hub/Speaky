/* Isolated DOM fixture. No API or AI calls, no dependency install. */
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('static/index.html','utf8');
assert(html.includes('learning-hub-ui.css?v=1.0'),'UI stylesheet present');
assert(html.indexOf('learning-hub-ui.js?v=1.0')<html.toLowerCase().lastIndexOf('</body>'));
assert.equal((html.match(/learning-hub-ui\.js/g)||[]).length,1,'one UI script');
assert.equal((html.match(/learning-hub-ui\.css/g)||[]).length,1,'one UI stylesheet');
let document,mobile=false,mutations=[];
class E{
 constructor(tag,cls='',text=''){this.tagName=tag;this.className=cls;this.textContent=text;this.children=[];this.dataset={};this.attrs={};this.listeners={};this.parentElement=null;this.hidden=false;this.disabled=false;this.inert=false;this.id='';}
 get classList(){const self=this;return {
  contains:x=>self.className.split(/\s+/).includes(x),
  add(...xs){self.className=[...new Set([...self.className.split(/\s+/).filter(Boolean),...xs])].join(' ');},
  remove(...xs){self.className=self.className.split(/\s+/).filter(x=>!xs.includes(x)).join(' ');},
  toggle(x,v){const next=v===undefined?!this.contains(x):v;if(next)this.add(x);else this.remove(x);return next;}
 };}
 append(...xs){for(const x of xs){if(x.parentElement)x.parentElement.children=x.parentElement.children.filter(y=>y!==x);x.parentElement=this;this.children.push(x);}}
 insertBefore(x,ref){if(x.parentElement)x.parentElement.children=x.parentElement.children.filter(y=>y!==x);x.parentElement=this;let i=this.children.indexOf(ref);if(i<0)i=this.children.length;this.children.splice(i,0,x);}
 replaceChildren(...xs){for(const x of this.children)x.parentElement=null;this.children=[];this.append(...xs);}
 get firstChild(){return this.children[0]||null;}
 getAttribute(key){return this.attrs[key]??null;}
 setAttribute(key,value){this.attrs[key]=String(value);}
 addEventListener(event,fn){(this.listeners[event]??=[]).push(fn);}
 click(){if(this.disabled||this.hidden)return;for(const fn of this.listeners.click||[])fn({preventDefault(){}});}
 contains(el){return el===this||this.children.some(x=>x.contains(el));}
 focus(){document.activeElement=this;}
 scrollIntoView(){this.scrolled=true;}
 descendants(){return this.children.flatMap(c=>[c,...c.descendants()]);}
 querySelectorAll(s){if(s==='button[data-mode]')return this.descendants().filter(x=>x.tagName==='button'&&x.dataset.mode);if(s==='.home-categories button[data-filter]')return this.descendants().filter(x=>x.tagName==='button'&&x.dataset.filter&&x.parentElement.classList.contains('home-categories'));return [];}
 querySelector(s){if(s===':scope > header')return this.children.find(x=>x.tagName==='header')||null;return this.querySelectorAll(s)[0]||null;}
}
const body=new E('body','speaky-app community-home-page'),header=new E('header'),main=new E('main'),root=new E('html');
root.lang='vi';root.append(body);body.append(header,main);
function id(tag,key,cls='',text=''){const e=new E(tag,cls,text);e.id=key;return e;}
const modes=id('nav','modes'),workspace=id('section','workspace'),chat=id('aside','communitySidebar'),chatToggle=id('button','communityChatToggle'),history=id('button','topHistory'),book=id('button','book'),dash=id('button','topDashboard');
header.append(history,book,dash);main.append(modes,workspace,chat);chat.append(chatToggle);chatToggle.setAttribute('aria-expanded','false');chatToggle.addEventListener('click',()=>chatToggle.setAttribute('aria-expanded','true'));
const categories=new E('div','home-categories'),news=new E('button','home-filter','Tin tức'),food=new E('button','home-filter active','Ẩm thực'),lesson=new E('article','home-lesson-card'),ad=new E('article','speaky-native-ad');
news.dataset.filter='News';food.dataset.filter='Food & Drink';categories.append(news,food);workspace.append(categories,lesson,ad);
const clicks=[];const nativeModes=['Home','YouTube','Say it Right','Reaction'].map(key=>{const e=new E('button',key==='Home'?'active':'',key);e.dataset.mode=key;modes.append(e);e.addEventListener('click',()=>{clicks.push(key);for(const b of nativeModes)b.classList.toggle('active',b===e);body.classList.toggle('community-home-page',key==='Home');if(key==='Home'){workspace.replaceChildren(categories,lesson,ad);}else workspace.replaceChildren(new E('div','lesson-panel'));});return e;});
news.addEventListener('click',()=>{clicks.push('News');food.classList.remove('active');news.classList.add('active');});
history.addEventListener('click',()=>{clicks.push('History');history.classList.add('active');nativeModes.forEach(x=>x.classList.remove('active'));});
document={body,documentElement:root,activeElement:null,getElementById:key=>root.descendants().find(x=>x.id===key)||null,createElement:tag=>new E(tag),addEventListener(){}};
const ctx={document,window:{matchMedia:()=>({matches:mobile}),addEventListener(){}},MutationObserver:class{constructor(fn){mutations.push(fn)}observe(){}},requestAnimationFrame:fn=>fn(),setTimeout:()=>1,clearTimeout(){}};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('static/learning-hub-ui.js','utf8'),ctx);
const tick=()=>mutations.forEach(fn=>fn());
const sidebar=document.getElementById('learningHubSidebar');
const proxy=key=>sidebar.descendants().find(x=>x.dataset.hubKey===key);
assert(body.classList.contains('speaky-hub-ui'));assert(body.classList.contains('hub-ready'));
assert(proxy('Home').classList.contains('is-active'));
assert.equal(workspace.children[2],ad,'ad element was not moved');
proxy('News').click();tick();assert.equal(clicks.at(-1),'News');assert(proxy('News').classList.contains('is-active'));
proxy('YouTube').click();tick();assert.equal(clicks.at(-1),'YouTube');assert(proxy('YouTube').classList.contains('is-active'));
proxy('News').click();tick();assert.deepEqual(clicks.slice(-2),['Home','News']);assert.equal(workspace.children[2],ad);
proxy('Community Chat').click();tick();assert.equal(chatToggle.getAttribute('aria-expanded'),'true');assert(chat.scrolled);
history.disabled=true;tick();assert(proxy('History').disabled);proxy('History').click();assert.notEqual(clicks.at(-1),'History');
history.disabled=false;tick();proxy('History').click();tick();assert.equal(clicks.at(-1),'History');assert(proxy('History').classList.contains('is-active'));
const fallback=sidebar.descendants().find(x=>x.className==='hub-plain');fallback.click();tick();assert(!body.classList.contains('speaky-hub-ui'));assert(!history.classList.contains('hub-original-control'));assert(sidebar.inert);
mobile=true;document.getElementById('learningHubMenu').click();tick();assert(body.classList.contains('speaky-hub-ui'));assert(body.classList.contains('hub-nav-open'));assert(!sidebar.inert);
console.log('Learning Hub UI smoke: native navigation, topic proxy, ads preserved, chat toggle, busy/disabled, classic/mobile passed');
