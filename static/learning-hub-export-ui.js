(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const api=window.SpeakyHubExport;
  let rows=[], selected=new Set(), busy=false, loaded=false;
  const filtered=()=>rows.filter(r=>String(r.title||'').toLowerCase().includes($('search').value.trim().toLowerCase()));
  const setStatus=(text,warn=false)=>{$('status').textContent=text;$('status').classList.toggle('warn',warn)};
  function draw(){
    $('lessons').replaceChildren();
    for(const row of filtered()){
      const label=document.createElement('label');label.className='row';
      const input=document.createElement('input');input.type='checkbox';input.checked=selected.has(row.id);input.disabled=busy;input.onchange=()=>{if(input.checked)selected.add(row.id);else selected.delete(row.id);update()};
      const info=document.createElement('div'),title=document.createElement('strong'),sub=document.createElement('small');title.textContent=row.title||'Bài chưa có tiêu đề';sub.className='muted';sub.textContent=typeof row.created_at==='string'?row.created_at.slice(0,10):'';info.append(title,sub);
      const kind=document.createElement('span');kind.className='tag';kind.textContent=row.kind;
      label.append(input,info,kind);$('lessons').append(label);
    }update();
  }
  function update(){
    $('count').textContent=selected.size+' bài đã chọn';
    $('export').disabled=busy||!selected.size||!loaded;
    $('refresh').disabled=busy;
    $('all').disabled=busy||!filtered().length;
    $('clear').disabled=busy||!selected.size;
  }
  async function get(path){
    const r=await fetch(path,{credentials:'same-origin',cache:'no-store',method:'GET',headers:{Accept:'application/json'}});
    if(r.status===401||r.status===403)throw Error('Phiên đăng nhập chưa hợp lệ. Về FluenBee đăng nhập rồi tải lại.');
    if(!r.ok)throw Error('HTTP '+r.status);
    const contentType=r.headers.get('content-type')||'';
    if(!contentType.includes('application/json'))throw Error('Đăng nhập FluenBee rồi tải lại History.');
    return r.json();
  }
  async function refresh(){
    if(busy)return;busy=true;loaded=false;rows=[];selected.clear();draw();setStatus('Đang tải danh sách bài học…');
    try{rows=api.historyRows(await get('/api/history'));loaded=true;setStatus(rows.length?rows.length+' bài video/audio có thể chuyển.':'Không tìm thấy bài video/audio trong History.');}
    catch(e){setStatus(e.message||'Không tải được History.',true)}finally{busy=false;draw()}
  }
  function save(data){
    const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json;charset=utf-8'});
    const href=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=href;a.download='FluenBee-Learning-Hub-'+new Date().toISOString().slice(0,10)+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),15000);
  }
  async function exportSelected(){
    if(busy||!selected.size)return;
    const chosen=rows.filter(x=>selected.has(x.id));busy=true;draw();
    const lessons=[],errors=[],missing={transcript:0,words:0,qa:0,exercises:0,mindmap:0,infographic:0};
    try {
      for(const [idx,row] of chosen.entries()){
        setStatus('Đang đọc bài '+(idx+1)+' / '+chosen.length+'…');
        try {
          const data=await get('/api/history/'+encodeURIComponent(row.id));
          if(!data||typeof data.data!=='object'||!data.data)throw Error('Không có nội dung đã lưu');
          const mapped=api.toHub(row,data);lessons.push(mapped);
          for(const key of Object.keys(missing)){if(!mapped[key]||!mapped[key].length)missing[key]++}
        } catch(e){errors.push(String(row.title||row.id)+': '+(e.message||'Lỗi đọc'))}
      }
      if(!lessons.length){setStatus('Không xuất được bài nào.\n'+errors.join('\n'),true);return}
      save({schema:'speaky-learning-hub-export-v1',exported_at:new Date().toISOString(),lessons});
      setStatus('Đã tải xuống '+lessons.length+' bài. Nhập JSON vào Learning Hub.\nMục thiếu trong dữ liệu lưu: transcript '+missing.transcript+', vocabulary '+missing.words+', Q&A '+missing.qa+', Listening Lab '+missing.exercises+', mindmap '+missing.mindmap+', infographic '+missing.infographic+'.'+(errors.length?'\nKhông xuất được '+errors.length+' bài:\n'+errors.join('\n'):''),Boolean(errors.length));
    } finally{busy=false;draw()}
  }
  $('all').onclick=()=>{filtered().forEach(r=>selected.add(r.id));draw()};
  $('clear').onclick=()=>{selected.clear();draw()};
  $('search').oninput=draw;$('refresh').onclick=refresh;$('export').onclick=exportSelected;refresh();
})();
