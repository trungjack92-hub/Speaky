/* Copyright controls are admin-only; previews contain no protected lesson data. */
(() => {
 'use strict';
 const vi=()=>document.documentElement.lang==='vi';
 const t=(a,b)=>vi()?a:b;
 const admin=()=>window.SpeakyAuth?.role?.()==='admin';
 const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
 const button=(text,fn)=>{const b=node('button',text);b.type='button';b.onclick=fn;return b};
 async function api(path,body){
  const res=await fetch(path,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const data=await res.json();if(!res.ok)throw Error(typeof data.detail==='string'?data.detail:'Request failed ('+res.status+')');return data;
 }
 function modal(title){
  const d=node('dialog',undefined,'copyright-dialog'),head=node('div',undefined,'copyright-heading');
  head.append(node('h2',title),button(t('Đóng','Close'),()=>d.close()));d.append(head);
  d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);d.showModal();return d;
 }
 const statusNames=()=>({full:t('Bài học đầy đủ được phép công khai','Full lesson sharing enabled'),embed_only:t('Chỉ nhúng video; tài liệu học chưa được phép chia sẻ','Embed only; lesson sharing not verified'),link_only:t('Chỉ mở trên YouTube','YouTube link only'),unavailable:t('Chưa xác minh hoặc video không công khai','Unverified or not public')});
 async function manage(selection){
  if(!admin())return;
  const d=modal(t('Quản lý bản quyền','Copyright management')),status=node('p',t('Đang kiểm tra…','Checking…'),'copyright-status');
  status.setAttribute('role','status');d.append(status);
  const content=node('div',undefined,'copyright-content');d.append(content);
  const refresh=button(t('Kiểm tra lại YouTube','Refresh YouTube check'),()=>load(true));d.append(refresh);
  async function load(force=false){
   refresh.disabled=true;status.textContent=t('Đang kiểm tra…','Checking…');
   try{const info=await api('/api/admin/copyright/check',{...selection,force});if(d.isConnected)draw(info)}
   catch(e){status.textContent=e.message}finally{refresh.disabled=false}
  }
  function draw(info){
   content.replaceChildren();
   status.textContent=statusNames()[info.scope]||'Unknown';
   const meta=node('dl',undefined,'copyright-meta');
   const entries=[
    [t('Video','Video'),info.title||info.video_id],
    [t('Kênh','Channel'),info.channel||'—'],
    [t('Giấy phép','License'),info.license==='creativeCommon'?'Creative Commons (CC BY)':info.license==='youtube'?'Standard YouTube License':t('Chưa xác minh','Unknown')],
    [t('Cho phép nhúng','Embedding'),info.embeddable===true?t('Có','Allowed'):info.embeddable===false?t('Không','Not allowed'):'—'],
    [t('Trạng thái video','Visibility'),info.privacy||'—'],
    [t('Kiểm tra gần nhất','Last checked'),info.checked_at?new Date(info.checked_at*1000).toLocaleString():'—'],
   ];
   for(const [label,value] of entries)meta.append(node('dt',label),node('dd',value));
   if(info.state!=='ok')meta.append(node('dt',t('Trạng thái API','API status')),node('dd',info.state==='not_configured'?'YOUTUBE_DATA_API_KEY not configured':info.state));
   content.append(meta);
   const form=node('form',undefined,'copyright-form');
   const basis=node('select');basis.required=true;
   for(const [value,label] of [['restricted',t('Chưa xác nhận / thu hồi quyền chia sẻ','Not confirmed / revoke full sharing')],['cc_by','Creative Commons — CC BY'],['written_permission',t('Văn bản cấp phép từ chủ sở hữu','Written permission from rights holder')],['own_content',t('Nội dung do mình sở hữu','Own content')]]){
    const option=node('option',label);option.value=value;basis.append(option);
   }
   basis.value=info.permission?.basis||'restricted';
   const evidence=node('textarea');evidence.maxLength=2000;evidence.rows=3;evidence.value=info.permission?.evidence||'';
   evidence.placeholder=t('Số tham chiếu/vị trí bằng chứng, phạm vi và điều kiện giấy phép. Không nhập mật khẩu hoặc API key.','Evidence reference, scope and license conditions. No passwords or API keys.');
   const attribution=node('textarea');attribution.maxLength=500;attribution.rows=2;attribution.value=info.permission?.attribution||'';
   attribution.placeholder=t('Ghi công công khai: tác giả/chủ sở hữu, nguồn và URL giấy phép CC BY nếu áp dụng','Public credit: author/rights holder, source and CC BY license URL if applicable');
   const confirm=node('input');confirm.type='checkbox';
   const ack=node('label',undefined,'copyright-ack');ack.append(confirm,node('span',t('Tôi đã kiểm tra quyền của người cấp phép, quyền sao chép, dịch/chuyển thể, chia sẻ công khai, sử dụng thương mại và các điều khoản nền tảng áp dụng.','I checked the rights holder, copying, translation/adaptation, public redistribution, commercial use and applicable platform terms.')));
   const field=(name,control)=>{const l=node('label',name);l.append(control);return l};
   const details=node('div',undefined,'copyright-form');
   details.append(field(t('Bằng chứng (chỉ Admin)','Evidence (admin only)'),evidence),field(t('Ghi công (hiển thị công khai)','Attribution (public)'),attribution),ack);
   const submit=node('button',t('Lưu quyết định','Save decision'),'primary');submit.type='submit';
   function update(){const restricted=basis.value==='restricted';details.hidden=restricted;evidence.required=attribution.required=confirm.required=!restricted;submit.disabled=!restricted&&(!info.fresh||!info.embeddable||info.privacy!=='public')}
   basis.onchange=update;update();
   form.append(field(t('Cơ sở quyền sử dụng','Permission basis'),basis),details,submit);
   form.onsubmit=async e=>{
    e.preventDefault();if(!admin()||submit.disabled)return;
    submit.disabled=true;try{
     const saved=await api('/api/admin/copyright/review',{video_id:info.video_id,basis:basis.value,evidence:evidence.value,attribution:attribution.value,confirmed:confirm.checked});
     if(d.isConnected){draw(saved);status.textContent=t('Đã lưu. ','Saved. ')+statusNames()[saved.scope]}
    }catch(err){status.textContent=err.message;update()}
   };
   content.append(form);
  }
  await load();
 }
 function preview(lesson){
  const d=modal(lesson.title||'YouTube');
  const data=lesson.data||{},valid=/^[\w-]{11}$/.test(data.youtube_id||'');
  d.append(node('p',t('Tài liệu học chưa được phép chia sẻ công khai. Nội dung gốc không được sao chép sang History.','Lesson materials are not currently cleared for public sharing. No copy is added to History.')));
  if(valid&&data.can_embed===true){
   const iframe=node('iframe',undefined,'copyright-preview-player');iframe.src='https://www.youtube.com/embed/'+data.youtube_id;
   iframe.title=lesson.title||'YouTube';iframe.allowFullscreen=true;iframe.referrerPolicy='strict-origin-when-cross-origin';iframe.setAttribute('allow','encrypted-media; picture-in-picture');d.append(iframe);
  }
  if(valid){
   const source=node('a',t('Xem trên YouTube','Watch on YouTube'));source.href='https://www.youtube.com/watch?v='+data.youtube_id;source.target='_blank';source.rel='noopener noreferrer';d.append(source);
  }
 }
 function credit(data){
  const a=data?.public_attribution;if(!a||typeof a.source!=='string')return;
  let u;try{u=new URL(a.source)}catch{return}
  if(u.protocol!=='https:'||u.hostname!=='www.youtube.com')return;
  const line=node('div',undefined,'copyright-credit'),link=node('a',a.title||'YouTube');link.href=u.href;link.target='_blank';link.rel='noopener noreferrer';
  line.append(node('span',t('Nguồn: ','Source: ')),link,node('span',' · '+[a.creator,a.basis,a.credit,a.changes].filter(Boolean).join(' · ')));
  if(typeof a.license_url==='string'&&/^https:\/\/creativecommons\.org\/licenses\/by\/\d+\.\d+\/?$/.test(a.license_url)){const license=node('a',' CC BY');license.href=a.license_url;license.target='_blank';license.rel='noopener noreferrer';line.append(license)}
  return line;
 }
 window.SpeakyCopyright={openURL:url=>manage({url}),openLesson:(lesson_id,publication=false)=>manage({lesson_id,publication}),preview,credit};
})();
