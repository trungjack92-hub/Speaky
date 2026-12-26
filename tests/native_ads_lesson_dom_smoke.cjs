/* Minimal DOM fixture models the verified vocabulary groups and Listening root.
   Does not require a browser or access to any real lesson/AI endpoint. */
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
class E{
 constructor(tag='div',cls=''){this.tagName=tag;this.className=cls;this.children=[];this.dataset={};this.parentElement=null;this.hidden=false;this.textContent='';this.classList={contains:x=>this.className.split(' ').includes(x),add:x=>this.className+=' '+x};}
 matches(s){if(s==='[hidden]')return this.hidden;if(s.startsWith('.'))return this.className.split(' ').includes(s.slice(1));const m=s.match(/^\[data-native-ad-area="([^"]+)"\]$/);return m?this.dataset.nativeAdArea===m[1]:false;}
 closest(s){for(let n=this;n;n=n.parentElement)if(n.matches(s))return n;return null;}
 querySelectorAll(s){const out=[];for(const c of this.children){if(c.matches(s))out.push(c);out.push(...c.querySelectorAll(s));}return out;}
 querySelector(s){return this.querySelectorAll(s)[0]||null;}
 append(...nodes){for(const n of nodes){n.remove();n.parentElement=this;this.children.push(n);}}
 after(n){const p=this.parentElement;n.remove();p.children.splice(p.children.indexOf(this)+1,0,n);n.parentElement=p;}
 get nextElementSibling(){return this.parentElement?.children[this.parentElement.children.indexOf(this)+1]||null;}
 remove(){if(this.parentElement){const p=this.parentElement;p.children.splice(p.children.indexOf(this),1);this.parentElement=null;}}
 replaceChildren(...n){for(const c of [...this.children])c.remove();this.append(...n);}
 setAttribute(){}
}
const workspace=new E('section'),vocab=new E(),featured=new E('section','youtube-vocab-group'),more=new E('section','youtube-vocab-group');
workspace.append(vocab);vocab.append(featured,more);
const words=Array.from({length:13},(_,i)=>{const c=new E('article','youtube-vocab-card');c.textContent='Word '+(i+1);return c;});
featured.append(new E('h3'),...words.slice(0,3));more.append(new E('h3'),...words.slice(3));
const campaign={id:'a'.repeat(32),categories:[],sponsor:'Speaky',title:'Demo',title_vi:'Demo',description:'Practice',description_vi:'',house:true,image:'/native-ads-demo.webp',url:'#homeSearch',token:'t'};
let changed;
const ctx={window:{SpeakyAuth:{role:()=> 'guest'}},document:{getElementById:id=>id==='workspace'?workspace:null,createElement:tag=>new E(tag)},MutationObserver:class{constructor(fn){changed=fn;}observe(){}},fetch:async()=>({ok:true,json:async()=>({campaigns:[campaign]})}),requestAnimationFrame:fn=>fn(),setInterval:()=>{},crypto:require('node:crypto').webcrypto};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('static/native-ads.js','utf8'),ctx);
(async()=>{
 await new Promise(resolve=>setImmediate(resolve));
 const ads=()=>workspace.querySelectorAll('[data-native-ad-area="vocabulary"]');
 assert.equal(ads().length,3);
 for(const i of [3,7,11])assert.equal(words[i].nextElementSibling.dataset.nativeAdArea,'vocabulary');
 assert.equal(workspace.querySelectorAll('.youtube-vocab-card').length,13);
 const first=ads()[0];changed();assert.equal(ads()[0],first,'no re-render on normal mutation');
 for(const card of words.slice(7))card.hidden=true;
 changed();assert.equal(ads().length,1,'only visible words count');
 const panel=new E(),root=new E('section','ll-root'),exercise=new E('div','ll-sentence');
 root.append(exercise);panel.append(root);workspace.replaceChildren(panel);changed();
 const listening=workspace.querySelectorAll('[data-native-ad-area="listening"]');
 assert.equal(ads().length,0);assert.equal(listening.length,1);
 assert.equal(root.nextElementSibling,listening[0]);assert.equal(root.children.length,1,'exercise DOM untouched');
 exercise.append(new E('input'));changed();assert.equal(root.nextElementSibling,listening[0],'same ad after sentence change');
 workspace.replaceChildren(new E('div'));changed();
 assert.equal(workspace.querySelectorAll('[data-native-ad-area="listening"]').length,0);
 console.log('Lesson DOM: cross-group placement, hidden filtering, no duplicates, outside listening root, tab cleanup passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
