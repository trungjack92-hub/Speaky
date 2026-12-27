const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
class E{
 constructor(tag){this.tag=tag;this.children=[];this.isConnected=true;this.attrs={}}
 append(...children){this.children.push(...children)}
 setAttribute(k,v){this.attrs[k]=v}
 addEventListener(){}
 showModal(){this.open=true}
}
const body=new E('body'),window={SpeakyAuth:{role:()=> 'member'}};
let calls=0;
const sandbox={window,document:{body,documentElement:{lang:'vi'},createElement:t=>new E(t)},fetch:async()=>{calls++;throw Error('Member must not call admin API')},URL};
vm.runInNewContext(fs.readFileSync('static/copyright-checker-v1.js','utf8'),sandbox);
(async()=>{
 await window.SpeakyCopyright.openURL('https://youtu.be/aBcDeFG1234');
 await window.SpeakyCopyright.openLesson('a'.repeat(32));
 assert.equal(calls,0);assert.equal(body.children.length,0);
 window.SpeakyCopyright.preview({title:'Video',data:{youtube_id:'aBcDeFG1234',can_embed:true,transcript:'PRIVATE'}});
 const dialog=body.children[0];assert.ok(dialog.children.some(x=>x.tag==='iframe'&&x.src==='https://www.youtube.com/embed/aBcDeFG1234'));
 assert.ok(!JSON.stringify(dialog).includes('PRIVATE'));
 window.SpeakyCopyright.preview({title:'Unknown',data:{youtube_id:null,can_embed:false}});
 assert.ok(!body.children[1].children.some(x=>x.tag==='iframe'||x.tag==='a'));
 console.log('Copyright admin-only client checker, restricted preview and no caption rendering: PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
