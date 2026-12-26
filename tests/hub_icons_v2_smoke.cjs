'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'),vm=require('node:vm');
const {update}=require('../scripts/install_hub_icons_v2.cjs');
for(const src of ['hub-shell-v2.js','learning-hub-ui.js']){const html='<head></head><body><script src="'+src+'"></script></body>';const updated=update(html);assert.equal(update(updated),updated);assert(updated.includes('hub-icons-v2.css'));assert(updated.includes('hub-icons-v2.js'));assert.equal(updated.replace('<link rel="stylesheet" href="hub-icons-v2.css?v=2.1">','').replace('<script src="hub-icons-v2.js?v=2.1"></script>',''),html)}
assert.throws(()=>update('<head></head><body></body>'));
function element(){return {children:[],dataset:{},attrs:{},className:'',classList:{toggle(k,v){this[k]=v}},setAttribute(k,v){this.attrs[k]=v},removeAttribute(k){delete this.attrs[k]},append(x){this.children.push(x)},prepend(x){this.children.unshift(x)},replaceChildren(...x){this.children=x},querySelector(){return this.children.find(x=>x.className==='hub-footer-icon')||null}}}
const row=k=>{const r=element(),glyph=element();r.dataset.hubKey=k;r.querySelector=()=>glyph;return r};
const home=row('Home'),history=row('History'),video=row('YouTube'),category=row('Sports'),unknown=row('Unknown custom category'),classic=element();
const sidebar={querySelectorAll:q=>q.includes('not(')?[home,history,video]:[home,history,video,category,unknown],querySelector:()=>classic};
let refresh;
const context={document:{getElementById:()=>sidebar,createElement:element,createElementNS:element,addEventListener(){}},window:{location:{hash:'#youtube'},addEventListener(){}},MutationObserver:class{constructor(fn){refresh=fn}observe(){}},requestAnimationFrame:fn=>fn()};
vm.runInNewContext(fs.readFileSync('static/hub-icons-v2.js','utf8'),context);
for(const r of [home,history,video,category,unknown]){const g=r.querySelector();assert.equal(g.children.length,1);assert(g.children[0].children[0].attrs.d);assert.equal(g.dataset.hubVector,'1')}
assert.equal(video.attrs['aria-current'],'page');assert(!history.classList['is-active']);assert.equal(classic.children.length,1);refresh();assert.equal(classic.children.length,1);
console.log('Hub icon installer, vector mapping, fallback, current-page state and idempotence passed.');
