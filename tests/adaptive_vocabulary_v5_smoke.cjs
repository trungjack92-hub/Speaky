const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
class E{
 constructor(tag){this.tag=tag;this.className='';this.children=[];this.dataset={};this.attrs={};this.props={};this.listeners={};this.style={setProperty:(k,v)=>this.props[k]=v};this.classList={add:c=>{this.className+=' '+c},remove:c=>{this.className=this.className.split(' ').filter(x=>x!==c).join(' ')}};this.isConnected=true;this.complete=false;}
 append(...nodes){for(const n of nodes){n.parentElement=this;this.children.push(n)}}
 setAttribute(k,v){this.attrs[k]=String(v)}
 removeAttribute(k){delete this[k];delete this.attrs[k]}
 addEventListener(k,f){this.listeners[k]=f}
 remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(n=>n!==this);}
 contains(target){return this===target||this.children.some(n=>n.contains?.(target))}
}
const doc={createElement:t=>new E(t)};
const window={};
vm.runInNewContext(fs.readFileSync('static/visual-word-building.js','utf8'),{window,document:doc});
const mounting=window.SpeakyVisualWordBuilding.mount;
const t=(label,asset='a')=>({label,vi:'nghĩa',en:'meaning',asset:asset.repeat(32)});
const makeWord=(phrase,tiles)=>({phrase,meaning:'nghĩa',visual_building:{version:3,mode:tiles.length===1?'single':'sequence',tiles}});
const card=new E('article'),header=new E('div');header.append(new E('h4'));
const word=makeWord('stop doubting yourself',[t('stop doubting yourself')]),before=JSON.stringify(word);
const strip=mounting(word,header,card,'vi');
assert.equal(header.children.length,1,'full-width heading remains outside image body');
assert.equal(card.dataset.visualCount,'1');
assert.ok(strip.className.includes('visual-no-caption'));
const tile=strip.children[0].children[0],img=tile.children[0].children[0];
assert.equal(tile.children.length,1);assert.equal(img.src,'/api/visual-word-building/'+'a'.repeat(32));
assert.equal(typeof tile.children[0].onclick,'function');
img.naturalWidth=300;img.naturalHeight=600;img.listeners.load();
assert.equal(card.dataset.visualShape,'portrait');assert.equal(card.props['--visual-natural-width'],'180px');
img.naturalWidth=768;img.naturalHeight=512;img.listeners.load();
assert.equal(card.dataset.visualShape,'landscape');assert.equal(card.props['--visual-natural-width'],'510px');
assert.equal(JSON.stringify(word),before);
const card2=new E('article'),one=mounting(makeWord("there's just no excuse",[t('no excuse')]),new E('div'),card2,'vi');
assert.equal(one.children[0].children[0].children.length,3,'distinct short-unit labels preserved');
const card3=new E('article'),multi=mounting(makeWord('soggy patch',[t('soggy'),t('patch','b')]),new E('div'),card3,'vi');
assert.equal(card3.dataset.visualCount,'2');assert.equal(multi.children[0].children.length,2);
assert.equal(mounting({phrase:'none',visual_building:{version:3,mode:'none',tiles:[]}},new E('div'),new E('article'),'vi'),undefined);
const source=fs.readFileSync('static/script.js','utf8');
const plays=[];const connected={play:(...args)=>plays.push(args),stopRepeat:()=>plays.push(['stop'])};
const sandbox={lang:'vi',el:(t,s,c)=>Object.assign(new E(t),{textContent:s??'',className:c??''}),$:()=>({}),youtubeController:()=>Promise.resolve(connected),lessonTimestamp:()=>''};
vm.runInNewContext(source.slice(source.indexOf('function lessonPlayback('),source.indexOf('function youtubeVocabularyCue(')),sandbox);
(async()=>{
 const host=new E('div'),play=sandbox.lessonPlayback(host,{clip_start:0,clip_end:50},{manualRange:false});
 await Promise.resolve();await Promise.resolve();
 assert.ok(!host.children.some(x=>x.tag==='details'),'manual timing UI removed for vocabulary');
 const button=new E('button');play.repeat({start:1,end:25},button);
 assert.deepEqual(plays.at(-1),[1,25,true]);assert.equal(button.attrs['aria-pressed'],'true');
 play.repeat({start:1,end:25},button);assert.deepEqual(plays.at(-1),['stop']);
 assert.equal(button.attrs['aria-pressed'],'false');
 const other=new E('div');sandbox.lessonPlayback(other,{clip_start:0,clip_end:50});
 assert.ok(other.children.some(x=>x.tag==='details'),'manual timing in other views remains untouched');
 assert.ok(source.includes('lessonPlayback(content, data,{manualRange:false})'));
 console.log('Adaptive portrait/wide/multi photos, intact captions/assets, no manual vocab loop, native repeat: PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
