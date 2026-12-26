'use strict';
const fs = require('node:fs');
const path = require('node:path');
const asset = 'hub-emoji-v22.css';
const link = '<link rel="stylesheet" href="hub-emoji-v22.css?v=2.2">';
function update(html) {
  if (!/(?:hub-shell-v2|learning-hub-ui)\.js/.test(html)) {
    throw Error('Cần cài Learning Hub UI V1.0.1 hoặc V2.0 trước.');
  }
  if ((html.match(/<\/head>/gi) || []).length !== 1) throw Error('Không nhận diện được head.');
  if (html.includes(asset)) {
    if (html.includes(link)) return html;
    throw Error('Đã có liên kết emoji khác phiên bản; kiểm tra index.html.');
  }
  return html.replace(/<\/head>/i, link + '\n</head>');
}
if (require.main === module) {
  try {
    const dir = path.join(__dirname, '../static');
    const file = path.join(dir, 'index.html');
    if (!fs.existsSync(path.join(dir, asset))) throw Error('Thiếu ' + asset);
    const old = fs.readFileSync(file, 'utf8');
    const next = update(old);
    if (next !== old) {
      const temporary = file + '.emoji-' + process.pid;
      fs.writeFileSync(temporary, next, { mode: fs.statSync(file).mode });
      if (fs.readFileSync(file, 'utf8') !== old) {
        fs.unlinkSync(temporary);
        throw Error('index.html vừa thay đổi.');
      }
      fs.renameSync(temporary, file);
    }
    console.log('Speaky Learning Hub Emoji Icons V2.2 ready.');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
module.exports = {update};
