'use strict';
const fs=require('node:fs'),path=require('node:path');
const css='<link rel="stylesheet" href="hub-transcript-split-v1.css?v=1.1">';
const js='<script src="hub-transcript-split-v1.js?v=1.1"></script>';
function update(html){
  if(!html.includes('hub-study-v2.js'))throw Error('Cần cài Learning Hub UI V2.0 trước.');
  if((html.match(/<\/head>/gi)||[]).length!==1||(html.match(/<\/body>/gi)||[]).length!==1)throw Error('Không nhận diện được index.html');
  const hasCss=html.includes('hub-transcript-split-v1.css'),hasJs=html.includes('hub-transcript-split-v1.js');
  if(hasCss&&hasJs&&html.includes(css)&&html.includes(js))return html;
  const oldCss=css.replace('v=1.1','v=1.0'),oldJs=js.replace('v=1.1','v=1.0');
  if(hasCss&&hasJs&&html.includes(oldCss)&&html.includes(oldJs)){
    return html.replace(oldCss,css).replace(oldJs,js);
  }
  if(hasCss||hasJs)throw Error('Đã có asset Split View chưa đầy đủ hoặc phiên bản không khớp.');
  return html.replace(/<\/head>/i,css+'\n</head>').replace(/<\/body>/i,js+'\n</body>');
}
if(require.main===module){
 try{
  const root=path.join(__dirname,'../static'),file=path.join(root,'index.html');
  for(const name of ['hub-transcript-split-v1.css','hub-transcript-split-v1.js'])if(!fs.existsSync(path.join(root,name)))throw Error('Thiếu '+name);
  const old=fs.readFileSync(file,'utf8'),next=update(old);
  if(old!==next){
   const temp=file+'.split-'+process.pid;
   fs.writeFileSync(temp,next,{mode:fs.statSync(file).mode});
   if(fs.readFileSync(file,'utf8')!==old){fs.unlinkSync(temp);throw Error('index.html vừa thay đổi')}
   fs.renameSync(temp,file);
  }
  console.log('Speaky Transcript & Vocabulary Split View V1.1 ready.');
 }catch(e){console.error(e.message);process.exitCode=1}
}
module.exports={update};
