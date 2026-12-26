/*
 * Speaky UI installer. Adds exactly two asset references to the existing HTML.
 * No line-number assumptions, no reformatting, no replacement of other content.
 */
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const CSS='<link rel="stylesheet" href="learning-hub-ui.css?v=1.0">';
const JS='<script src="learning-hub-ui.js?v=1.0"></script>';
function installMarkup(html) {
  const has=(id)=>new RegExp('\\bid\\s*=\\s*["\\\']'+id+'["\\\']','i').test(html);
  if(!has('workspace')||!has('modes')||!has('speakyShell')||!/\bspeaky-app\b/.test(html))throw Error('Không tìm thấy shell Speaky hiện tại (workspace, modes, speakyShell). Không sửa index.html.');
  const head=[...html.matchAll(/<\/head\s*>/gi)];
  const body=[...html.matchAll(/<\/body\s*>/gi)];
  if(head.length!==1||body.length!==1||head[0].index>=body[0].index)throw Error('HTML không có đúng một cặp thẻ đóng head/body. Không sửa index.html.');
  const cssRefs=[...html.matchAll(/learning-hub-ui\.css/gi)],jsRefs=[...html.matchAll(/learning-hub-ui\.js/gi)];
  if(cssRefs.length||jsRefs.length) {
    if(cssRefs.length===1&&jsRefs.length===1&&html.includes(CSS)&&html.includes(JS)){
      if(html.indexOf(CSS)<head[0].index&&html.indexOf(JS)>head[0].index&&html.indexOf(JS)<body[0].index)return html;
    }
    throw Error('Đã có tham chiếu Learning Hub khác hoặc thiếu một phần. Không ghi đè index.html.');
  }
  // Insert in reverse order so the original offsets remain valid.
  const bi=body[0].index,hi=head[0].index;
  const withJs=html.slice(0,bi)+JS+html.slice(bi);
  const out=withJs.slice(0,hi)+CSS+withJs.slice(hi);
  if(out.replace(CSS,'').replace(JS,'')!==html)throw Error('Kiểm tra toàn vẹn không đạt. Không sửa index.html.');
  return out;
}
if(require.main===module){
  const root=path.resolve(__dirname,'..');
  const file=path.join(root,'static','index.html');
  try{
    for(const name of ['learning-hub-ui.css','learning-hub-ui.js'])if(!fs.existsSync(path.join(root,'static',name)))throw Error('Thiếu asset '+name);
    const original=fs.readFileSync(file);
    const text=original.toString('utf8');
    if(!Buffer.from(text,'utf8').equals(original))throw Error('index.html không phải UTF-8 hợp lệ. Không sửa file.');
    const updated=installMarkup(text);
    if(updated===text){console.log('Learning Hub UI đã được gắn vào index.html; không thay đổi.');}
    else{
      const tmp=file+'.hub-tmp-'+process.pid;
      try{
        fs.writeFileSync(tmp,updated,{encoding:'utf8',mode:fs.statSync(file).mode,flag:'wx'});
        if(!fs.readFileSync(file).equals(original))throw Error('index.html vừa thay đổi trong lúc cài; không ghi đè.');
        fs.renameSync(tmp,file);
      }finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp)}
      console.log('Đã gắn 2 asset Learning Hub vào index.html. Mọi HTML và script khác giữ nguyên.');
    }
  }catch(e){console.error(e.message);process.exitCode=1;}
}
module.exports={installMarkup,CSS,JS};
