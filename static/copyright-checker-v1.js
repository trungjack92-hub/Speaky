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
 const statusNames=()=>({full:t('Bài học đầy đủ được phép công khai','Full lesson sharing enabled'),embed_only:t('Nhúng video + chỉ thẻ từ vựng đã duyệt (nếu có)','Embed + reviewed vocabulary only (if any)'),link_only:t('Chỉ mở trên YouTube','YouTube link only'),unavailable:t('Chưa xác minh hoặc video không công khai','Unverified or not public')});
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
   if(selection.lesson_id){
    const review=button(t('Kiểm tra / chỉnh nội dung học','Inspect / override learning material'),()=>reviewCards(selection));
    const retry=button(t('AI kiểm tra từ vựng & ngữ pháp','AI review vocabulary & grammar'),async()=>{
     if(!admin())return;retry.disabled=true;
     try{await api('/api/admin/copyright/auto-review',{lesson_id:selection.lesson_id,publication:!!selection.publication});status.textContent=t('Đã kiểm tra. Nội dung đủ điều kiện sẽ hiển thị cho thành viên.','Review completed. Eligible materials are visible to members.')}
     catch(err){status.textContent=err.message}finally{retry.disabled=false}
    });
    content.append(retry,review);
   }
  }
  await load();
 }
 function comparison(word,card){
  if(!word.thinking)return;
  const section=node('div',undefined,'copyright-comparison');
  for(const [heading,value,detail] of [[t('Cách nói thông thường','Simple wording'),word.thinking.ordinary,word.thinking.ordinary_focus],[t('Cụm từ đã chọn','Selected expression'),word.phrase,word.thinking.source_focus]]){
   const block=node('div');block.append(node('strong',heading),node('p',value),node('small',detail));section.append(block);
  }
  card.append(section,node('p',word.thinking.difference));
 }
 async function reviewCards(selection){
  if(!admin())return;
  const dialog=modal(t('Duyệt từ vựng và ngữ pháp','Review vocabulary and grammar'));
  const status=node('p',t('Đang tải…','Loading…'),'copyright-status');dialog.append(status);
  const section=node('div',undefined,'copyright-form');dialog.append(section);
  try{
   const payload={lesson_id:selection.lesson_id,publication:!!selection.publication};
   const result=await api('/api/admin/copyright/cards',payload);
   if(!dialog.isConnected)return;
   status.textContent=t('Chỉ chọn cụm thông dụng, ví dụ độc lập và ảnh có quyền sử dụng. Chỉ duyệt nội dung độc lập; không tái tạo transcript.','Select only reusable expressions, independent examples and images you may share. Review independent material only; do not reproduce the transcript.');
   const selected=new Set(result.selected||[]), sectionIds=new Set(result.selected_sections||[]), checks=[];
   section.append(node('h3',t('Từ vựng','Vocabulary')));
   const selectAll=button(t('Chọn tất cả ứng viên','Select all candidates'),()=>{
    let count=0;for(const x of checks){const allowed=x.group!=='word'||count++<60;x.check.checked=allowed;if(allowed)x.ids.add(x.id);else x.ids.delete(x.id);}
   });section.append(selectAll);
   if(!result.candidates.length)section.append(node('p',t('Chưa có thẻ phù hợp. Hãy nâng cấp bài học V5.2.','No suitable cards. Run the V5.2 lesson upgrade.')));
   for(const item of result.candidates){
    const card=node('article',undefined,'copyright-review-card'),label=node('label',undefined,'copyright-ack'),check=node('input');
    check.type='checkbox';check.checked=selected.has(item.id);check.onchange=()=>{if(check.checked)selected.add(item.id);else selected.delete(item.id);if(selected.size>60){selected.delete(item.id);check.checked=false;status.textContent=t('Tối đa 60 thẻ mỗi bài.','Maximum 60 cards per lesson.')}};
    checks.push({group:'word',check,ids:selected,id:item.id});label.append(check,node('strong',item.card.phrase));card.append(label,node('p',item.card.meaning));
    if(item.card.study_form)card.append(node('p',item.card.study_form));
    if(item.card.example)card.append(node('p',item.card.example));comparison(item.card,card);
    const art=window.SpeakyVisualWordBuilding?.mount(item.card,card,card,vi()?'vi':'en');if(art)card.append(art);
    section.append(card);
   }
   section.append(node('h3',t('Tổng quan và ngữ pháp độc lập','Independent overview and grammar')));
   for(const item of result.sections||[]){
    const card=node('article',undefined,'copyright-review-card'),label=node('label',undefined,'copyright-ack'),check=node('input');
    check.type='checkbox';check.checked=sectionIds.has(item.id);check.onchange=()=>{if(check.checked)sectionIds.add(item.id);else sectionIds.delete(item.id)};
    checks.push({group:'section',check,ids:sectionIds,id:item.id});
    label.append(check,node('strong',item.kind==='overview'?t('Tổng quan','Overview'):item.card.title));card.append(label);
    for(const key of ['summary','takeaway','pattern','explanation','example'])if(item.card[key])card.append(node('p',item.card[key]));
    for(const example of item.card.examples||[])card.append(node('p',example));
    section.append(card);
   }
   const evidence=node('textarea');evidence.maxLength=2000;evidence.rows=3;evidence.placeholder=t('Căn cứ chọn lọc / quyền sử dụng; không nhập thông tin bí mật','Review basis / permission; no confidential data');
   const confirm=node('input');confirm.type='checkbox';const ack=node('label',undefined,'copyright-ack');
   ack.append(confirm,node('span',t('Tôi đã kiểm tra từ vựng, ngữ pháp, tổng quan, ví dụ và hình; nội dung không tái tạo phần đáng kể của lời thoại, và có căn cứ hợp pháp để công khai.','I reviewed vocabulary, grammar, overview, examples and images, checked that they do not reproduce substantial dialogue, and have a lawful basis for publication.')));
   const save=button(t('Lưu nội dung đã duyệt','Save reviewed material'),async()=>{
    if(!admin())return;save.disabled=true;
    try{
     await api('/api/admin/copyright/cards',{...payload,selected:[...selected],revision:result.revision,sections:[...sectionIds],sections_revision:result.sections_revision,evidence:evidence.value,confirmed:confirm.checked});
     status.textContent=t('Đã lưu. Thành viên xem nội dung đã duyệt còn khớp phiên bản trong bài học.','Saved. Members see reviewed materials that still match this revision.');
    }catch(err){status.textContent=err.message}finally{save.disabled=false}
   });
   section.append(evidence,ack,save);
  }catch(err){status.textContent=err.message}
 }
 function preview(lesson){
  const d=modal(lesson.title||'YouTube');
  const data=lesson.data||{},valid=/^[\w-]{11}$/.test(data.youtube_id||'');
  const cards=Array.isArray(data.vocabulary)?data.vocabulary:[];
  d.append(node('p',cards.length?t('Từ vựng chọn lọc đã được Admin duyệt. Không chia sẻ transcript.','Selected vocabulary reviewed by an administrator. No transcript shared.'):t('Tài liệu học chưa được phép chia sẻ công khai. Nội dung gốc không được sao chép sang History.','Lesson materials are not currently cleared for public sharing. No copy is added to History.')));
  if(valid&&data.can_embed===true){
   const iframe=node('iframe',undefined,'copyright-preview-player');iframe.src='https://www.youtube.com/embed/'+data.youtube_id;
   iframe.title=lesson.title||'YouTube';iframe.allowFullscreen=true;iframe.referrerPolicy='strict-origin-when-cross-origin';iframe.setAttribute('allow','encrypted-media; picture-in-picture');d.append(iframe);
  }
  if(valid){
   const source=node('a',t('Xem trên YouTube','Watch on YouTube'));source.href='https://www.youtube.com/watch?v='+data.youtube_id;source.target='_blank';source.rel='noopener noreferrer';d.append(source);
  }
  if(cards.length){
   d.append(node('p',[data.source_title,data.source_channel].filter(Boolean).join(' · '),'copyright-credit'));
   const host=node('section',undefined,'copyright-reviewed-vocab'),nav=node('div',undefined,'copyright-vocab-nav');
   let index=0;const counter=node('span',''),prev=button(t('‹ Trước','‹ Previous'),()=>{index=Math.max(0,index-1);draw()}),next=button(t('Tiếp theo ›','Next ›'),()=>{index=Math.min(cards.length-1,index+1);draw()});
   function draw(){
    host.replaceChildren();const word=cards[index],card=node('article',undefined,'copyright-review-card');
    card.append(node('small',word.category||''),node('h2',word.phrase),node('p',word.meaning));
    const art=window.SpeakyVisualWordBuilding?.mount(word,card,card,vi()?'vi':'en');if(art)card.append(art);
    if(word.study_form)card.append(node('p',word.study_form));
    if(word.example)card.append(node('p',t('Ví dụ: ','Example: ')+word.example));comparison(word,card);
    if(typeof speechSynthesis!=='undefined'&&typeof SpeechSynthesisUtterance!=='undefined')card.append(button(t('▶ Nghe','▶ Listen'),()=>{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(word.study_form||word.phrase);u.lang='en-AU';speechSynthesis.speak(u)}));
    if(window.SpeakyAuth?.role?.()==='member'||admin()){
     const save=button(t('+ Lưu','+ Save'),async()=>{
      save.disabled=true;
      try{
       const response=await fetch('/api/vocabulary',{credentials:'same-origin',cache:'no-store'});
       if(!response.ok)throw Error('Could not check vocabulary');
       const saved=await response.json();
       if(!Array.isArray(saved))throw Error('Invalid vocabulary');
       if(!saved.some(x=>String(x.phrase).toLowerCase()===word.phrase.toLowerCase()))await api('/api/vocabulary',{phrase:word.phrase,meaning:word.meaning,category:word.category||'Key vocabulary',context:'',example:word.example||''});
       save.textContent=t('✓ Đã lưu','✓ Saved');if(typeof refreshBook==='function')refreshBook();
      }catch{save.disabled=false;save.textContent=t('Thử lại','Try again')}
     });card.append(save);
    }
    host.append(card);counter.textContent=(index+1)+' / '+cards.length;prev.disabled=index===0;next.disabled=index===cards.length-1;
   }
   nav.append(prev,counter,next);d.append(host,nav);draw();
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
