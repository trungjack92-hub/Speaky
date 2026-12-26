/* Inserts references without relying on line 1 of index.html. Optional history hooks are guarded. */
'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'), stat=path.join(root,'static');
const assets=['hub-shell-v2.css','hub-shell-v2.js','hub-study-v2.css','hub-study-v2.js'];
const css=n=>'<link rel="stylesheet" href="'+n+'?v=2.0">';
const js=n=>'<script src="'+n+'?v=2.0"></script>';
function unique(s,needle){return s.split(needle).length===2}
function htmlUpdate(s){
  if(!/\bid=["']workspace["']/.test(s)||!/\bid=["']modes["']/.test(s)||!unique(s.toLowerCase(),'</head>')||!unique(s.toLowerCase(),'</body>'))throw Error('Không nhận diện được Speaky shell; không sửa file.');
  const oldCss=s.includes('learning-hub-ui.css'),oldJs=s.includes('learning-hub-ui.js');
  if(oldCss!==oldJs)throw Error('Learning Hub V1 chưa đầy đủ; cần kiểm tra trước khi cài.');
  const shellCss=s.includes('hub-shell-v2.css'),shellJs=s.includes('hub-shell-v2.js');
  const studyCss=s.includes('hub-study-v2.css'),studyJs=s.includes('hub-study-v2.js');
  if(shellCss!==shellJs||studyCss!==studyJs||oldCss&&shellCss)throw Error('Giao diện Hub bị trùng hoặc thiếu asset; không sửa file.');
  if(studyCss)return s;
  return s.replace(/<\/head>/i,(!oldCss&&!shellCss?css(assets[0]):'')+css(assets[2])+'</head>').replace(/<\/body>/i,(!oldJs&&!shellJs?js(assets[1]):'')+js(assets[3])+'</body>');
}
function scriptUpdate(s){
  const before=[
    'function reset(){page=0;selected.clear();draw()}search.oninput=sort.onchange=reset;',
    "const rows=list.filter(x=>(cat==='All'||x.kind===cat)",
    'r.prepend(cb,info);if(items.length>1)'
  ];
  const after=[
    'function reset(){page=0;selected.clear();draw()}const hubStudyFilter=window.SpeakyHubStudy?.libraryFilters(list,tools,reset)||(()=>true);search.oninput=sort.onchange=reset;',
    "const rows=list.filter(x=>hubStudyFilter(x)&&(cat==='All'||x.kind===cat)",
    'window.SpeakyHubStudy?.decorateHistory(info,x);r.prepend(cb,info);if(items.length>1)'
  ];
  if(after.every(a=>unique(s,a)))return {text:s,history:true};
  if(after.some(a=>s.includes(a))||!before.every(a=>unique(s,a)))return {text:s,history:false};
  let result=s;for(let i=0;i<before.length;i++)result=result.replace(before[i],after[i]);
  return {text:result,history:true};
}
function install(){
  for(const n of assets)if(!fs.existsSync(path.join(stat,n)))throw Error('Thiếu asset '+n);
  const hf=path.join(stat,'index.html'),sf=path.join(stat,'script.js');
  const h=fs.readFileSync(hf,'utf8'),s=fs.readFileSync(sf,'utf8');
  if(!/\bfunction showResults\s*\(/.test(s))throw Error('Không nhận diện được render bài học; không sửa file.');
  const next=htmlUpdate(h), update=scriptUpdate(s);
  const files=[[hf,h,next],[sf,s,update.text]].filter(([,a,b])=>a!==b);
  for(const [f,a] of files)if(fs.readFileSync(f,'utf8')!==a)throw Error('File vừa thay đổi: '+f);
  for(const [f,,b] of files){const tmp=f+'.hub-v2-'+process.pid;fs.writeFileSync(tmp,b,{mode:fs.statSync(f).mode});fs.renameSync(tmp,f)}
  console.log('Learning Hub V2: '+(update.history?'giao diện + lọc Library':'giao diện bài học; Library giữ nguyên vì mã nguồn khác phiên bản'));
}
if(require.main===module){try{install()}catch(e){console.error(e.message);process.exitCode=1}}
module.exports={htmlUpdate,scriptUpdate};
