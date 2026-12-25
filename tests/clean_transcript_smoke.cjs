// Exercise actual transcript and lessonPlayback functions with a deterministic mock player.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
class Node {
 constructor(tag,text,cls=''){this.tagName=tag.toUpperCase();this.children=[];this.textContent=text??'';this.className=cls||'';this.attrs={};this.isConnected=true;this.scrollTop=0;this.open=false;this.disabled=false;this.value='';this.events={};this.rect={top:0,bottom:100,height:100};this.classList={contains:n=>this.className.split(' ').includes(n),add:n=>{if(!this.classList.contains(n))this.className+=' '+n},remove:n=>{this.className=this.className.split(' ').filter(v=>v!==n).join(' ')},toggle:n=>{const on=!this.classList.contains(n);this.classList[on?'add':'remove'](n);return on}};}
 append(...nodes){this.children.push(...nodes)}
 setAttribute(k,v){this.attrs[k]=v}
 removeAttribute(k){delete this.attrs[k]}
 addEventListener(k,v){this.events[k]=v}
 getBoundingClientRect(){return this.rect}
 scrollTo(opts){this.scrollTop=opts.top;this.lastScroll=opts}
 focus(){this.focused=true}
}
const panel=new Node('section'),frame=new Node('iframe');
const el=(tag,text,cls)=>new Node(tag,text,cls);
const calls=[];
let watcher=null,at=91;
const controller={watch(fn){watcher=fn},position(){return at},play(...args){calls.push(['play',...args])},stopRepeat(){calls.push(['stop'])}};
const context={el,lang:'en',$:id=>id==='youtubePlayer'?frame:null,youtubeController:()=>Promise.resolve(controller),youtubeMindmap:()=>el('button','Mindmap'),matchMedia:()=>({matches:true})};
vm.createContext(context);
const src=fs.readFileSync('static/script.js','utf8');
const get=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
vm.runInContext(get('function lessonTimestamp(', 'function youtubeVocabularyCue(')+get('function transcriptReadableText(', '\nasync function showNews('),context);
const cues=[{id:1,start:86.25,end:89.5,speaker:'00',text:'[SPEAKER_00] We can learn together.'},
 {id:2,start:90,end:95.75,text:'Keep moving forward.',source_cues:[{start:90,end:91.5,text:'Keep moving'},{start:92,end:95.75,text:'forward.'}]},
 {id:3,start:100.5,end:160.25,text:'We should focus on a practical plan. '+('This is an example of a complete sentence in a long caption. '.repeat(4))},
 {id:4,start:170,end:170,text:'Invalid zero-length range.'}];
const data={clip_start:86,clip_end:180,segments:cues,analysis:{segment_translations:[{id:'2',translation:'Hãy tiếp tục tiến về phía trước.'}]}};
const find=(n,cls)=>n.classList.contains(cls)?n:n.children.map(c=>find(c,cls)).find(Boolean);
const rowsOf=n=>find(n,'clean-transcript').children;
const click=n=>n.onclick();
context.youtubeTranscript(panel,data,(node,text)=>{node.textContent=text});
(async()=>{
 await Promise.resolve();await Promise.resolve();
 const list=find(panel,'clean-transcript'),rows=rowsOf(panel);
 assert.equal(find(rows[0],'youtube-readable-text').textContent,'We can learn together.');
 assert.equal(find(rows[0],'speaker'),undefined,'speaker badge is internal only');
 assert.equal(rows.length,4,'one row per actual saved cue, no fake sentence timings');
 assert.equal(find(rows[0],'clean-transcript-time').textContent,'1:26');
 assert.equal(find(rows[1],'translation').textContent,'Hãy tiếp tục tiến về phía trước.');
 assert.equal(rows[1].attrs['aria-current'],'true','initial actual player position');
 const spans=find(rows[1],'youtube-readable-text').children.filter(n=>n.classList.contains('clean-transcript-source-cue'));
 assert.equal(spans.length,2);
 assert.ok(spans[0].classList.contains('is-current-cue'));
 watcher(91.75);assert.equal(rows[1].attrs['aria-current'],undefined,'silence within grouped row clears highlight');
 watcher(93);assert.ok(spans[1].classList.contains('is-current-cue'));assert.ok(!spans[0].classList.contains('is-current-cue'));
 assert.equal(find(rows[3],'clean-transcript-repeat').disabled,true,'invalid ranges disabled');
 assert.ok(find(rows[2],'youtube-readable-text').textContent.includes('\n'),'long caption improves readability');
 assert.ok(find(rows[2],'youtube-readable-text').textContent.replace(/\s+/g,' ').trim()===cues[2].text.trim(),'all words retained');
 list.rect={top:10,bottom:110,height:100};rows[2].rect={top:300,bottom:390,height:90};
 watcher(100.5);assert.equal(rows[2].attrs['aria-current'],'true');assert.equal(rows[1].attrs['aria-current'],undefined);
 assert.ok(list.lastScroll.top>0);assert.equal(list.lastScroll.behavior,'auto');
 watcher(96);assert.equal(rows[2].attrs['aria-current'],undefined,'silence clears highlight');
 watcher(87);assert.equal(rows[0].attrs['aria-current'],'true','backward seek');
 watcher(89.5);assert.equal(rows[0].attrs['aria-current'],undefined,'exact caption end is exclusive');
 const repeat=find(rows[2],'clean-transcript-repeat');
 click(repeat);assert.deepEqual(calls.at(-1),['play',100.5,160.25,true],'long/estimated cue auto loops correct saved time range');
 assert.equal(repeat.attrs['aria-pressed'],'true');
 assert.equal(find(panel,'quick-lesson-range').open,false,'custom loop never forced open');
 click(repeat);assert.deepEqual(calls.at(-1),['stop']);assert.equal(repeat.attrs['aria-pressed'],'false');
 const shortRepeat=find(rows[0],'clean-transcript-repeat');click(shortRepeat);assert.deepEqual(calls.at(-1),['play',86.25,89.5,true]);
 click(find(rows[1],'clean-transcript-play'));assert.deepEqual(calls.at(-1),['play',90,95.75,false]);assert.equal(shortRepeat.attrs['aria-pressed'],'false');
 const toggle=find(panel,'youtube-transcript-tools').children[0];click(toggle);assert.ok(list.classList.contains('hide-translation'));click(toggle);assert.ok(!list.classList.contains('hide-translation'));
 // A custom loop is still available when requested, using the same controller.
 const custom=find(panel,'quick-lesson-range');const fields=custom.children[1];
 fields.children[0].children[0].value='00:01:30';fields.children[1].children[0].value='00:01:35';
 click(fields.children[2]);assert.deepEqual(calls.at(-1),['play',90,95,true]);
 frame.events['spokey-player-error']();assert.equal(repeat.disabled,true);
 list.isConnected=false;watcher(90);assert.equal(watcher,null,'detached transcript releases playhead watcher');
 // Exercise the real iframe controller with a deterministic clock/player.
 let tick,clock=0,pos=0,state=1;const ops=[];
 const YT={PlayerState:{PLAYING:1,ENDED:0},Player:function(frame,opts){
  this.seekTo=(n)=>{ops.push(['seek',n]);pos=n};
  this.playVideo=()=>{ops.push(['play']);state=1};
  this.pauseVideo=()=>{ops.push(['pause']);state=2};
  this.getCurrentTime=()=>pos;this.getPlayerState=()=>state;
  this.destroy=()=>{};this.loadVideoById=()=>ops.push(['reload']);
  Promise.resolve().then(opts.events.onReady);
 }};
 const playerContext={youtubeControllers:new WeakMap(),loadYouTubeAPI:()=>Promise.resolve(YT),setTimeout:()=>1,clearTimeout(){},setInterval:fn=>{tick=fn;return 1},clearInterval(){},performance:{now:()=>clock}};
 vm.createContext(playerContext);vm.runInContext(get('function youtubeController(', 'function lessonTimestamp('),playerContext);
 const c=await playerContext.youtubeController({isConnected:true,tagName:'IFRAME',dataset:{videoId:'abcdefghijk'}});
 c.play(12.24,16.519,false);assert.deepEqual(ops,[['seek',12.24],['play']]);
 pos=16.53;tick();assert.deepEqual(ops.at(-1),['pause'],'stop at fractional end');
 c.play(18.222,21.649,true);pos=19;tick();pos=21.66;clock=600;tick();
 assert.deepEqual(ops.at(-1),['seek',18.222],'repeat seeks without reloading the clip');
 console.log('Clean Transcript smoke: layout, translations, seek, exact stored boundaries, auto-repeat (including 59.75s caption), manual loop and tab cleanup OK');
})().catch(e=>{console.error(e);process.exitCode=1});
