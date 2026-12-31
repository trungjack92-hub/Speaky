// Read-only metadata for every video lesson, including legacy lessons.
function renderLessonVersion(host,info,locale,compact=false){
 if(!host||!info||!/^\d{9}$/.test(info.data_version)||!/^[A-Z0-9]{9}$/.test(info.lesson_code))return;
 const vi=locale==='vi',t=(a,b)=>vi?a:b;
 const states={current:t('Đã cập nhật','Current'),update:t('Cần nâng cấp','Update available'),review:t('Cần kiểm tra','Needs review')};
 const expanded=host.querySelector?.('details')?.open;
 host.replaceChildren();
 const label=el('span',t('Bài học ','Lesson ')+info.lesson_code+' · '+t('Dữ liệu ','Data ')+info.data_version);
 const badge=el('span',states[info.status]||states.review,'lesson-version-state '+info.status);
 host.append(label,badge);
 if(compact)return;
 const detail=el('details',null,'lesson-version-details');detail.open=!!expanded;
 detail.append(el('summary',t('Phiên bản hệ thống ','System release ')+info.release_code+' · '+t('Mục tiêu ','Target ')+info.target_version));
 const names={overview:'Overview',captions:t('Phụ đề','Captions'),listening_lab:'Listening Lab',vocabulary:t('Từ vựng','Vocabulary'),vocabulary_topics:t('Nhóm chủ đề từ vựng','Vocabulary topics'),vocabulary_quality:t('Không lọc theo điểm AI','No AI score filtering'),vocabulary_extraction:t('Độ bao phủ từ vựng','Vocabulary coverage'),visual_building:t('Hình ảnh: đối chiếu trực tiếp & giải phẫu','Direct meaning & anatomy review'),vocabulary_chunks:t('Cụm từ ngắn dễ nhớ','Memorable vocabulary chunks'),grammar:'Grammar',discussion:'Discussion'};
 const labels={ready:t('Đạt kiểm tra','Validated'),runtime:t('Theo giao diện hiện tại','Current runtime'),optional:t('Bổ sung tùy chọn','Optional enrichment'),update:t('Thiếu dữ liệu','Missing data'),review:t('Cần kiểm tra','Needs review')};
 for(const [key,part] of Object.entries(info.components||{})){
  const row=el('div',null,'lesson-version-component');
  let label=labels[part.status]||labels.review;
  if(part.note==='legacy_source')label+=t(' · Nguồn cũ được giữ nguyên',' · Original source retained');
  if(part.optional_missing>0)label+=key==='visual_building'?t(' · '+part.optional_missing+' cụm chưa kiểm định ảnh',' · '+part.optional_missing+' expressions pending image review'):t(' · '+part.optional_missing+' phân tích sâu tùy chọn',' · '+part.optional_missing+' optional detailed insights');
  row.append(el('span',names[key]||key),el('span',part.version+' / '+part.target+' · '+label));detail.append(row);
 }
 detail.append(el('small',t('Kiểm tra cấu trúc dữ liệu, không xác nhận độ chính xác tuyệt đối của phụ đề.','Structural checks do not guarantee caption accuracy.')));
 host.append(detail);
}
// A lesson-level action shares the same admin-only job API as History.
function mountSingleLessonUpgrade(host,id,locale,onUpdate){
 if(window.SpeakyAuth?.role?.()!=='admin'||!(/^[a-f0-9]{32}$/).test(id))return;
 const vi=locale==='vi',t=(a,b)=>vi?a:b,endpoint='/api/admin/lesson-upgrade';
 const button=el('button',t('↻ Nâng cấp bài học','↻ Upgrade lesson'),'lesson-version-upgrade');
 button.type='button';button.disabled=true;
 const status=el('small','','lesson-version-feedback');status.setAttribute('role','status');
 host.append(button,status);
 let busy=false,timer=null,ownJob=null,retryDelay=2000;
 async function request(path,body){
  const response=await speakyFetch(endpoint+path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const result=await response.json();if(!response.ok){const error=Error(typeof result.detail==='string'?result.detail:t('Không thể nâng cấp.','Upgrade request failed.'));error.status=response.status;throw error;}return result;
 }
 async function read(){
  const result=await request('/lesson/'+encodeURIComponent(id));
  if(!host.isConnected)return null;
  onUpdate(result);
  return result;
 }
 function paint(result,checked=false){
  if(!result||!host.isConnected)return;
  const job=result.job,running=job?.status==='running';
  if(['queued','running','vocabulary','illustrating'].includes(result.auto_visual?.status)){
   button.disabled=true;button.textContent=t('Đang tạo ảnh tự động…','Generating illustrations…');
   status.textContent=t('Ảnh đang được xử lý tự động; không cần nâng cấp thủ công.','Automatic visual work is in progress; no manual upgrade needed.');
   clearTimeout(timer);timer=setTimeout(refresh,5000);return;
  }
  button.disabled=busy||running||!result.available;
  button.textContent=running&&job.current===id?t('Đang nâng cấp…','Upgrading…'):result.lesson_version?.status==='current'&&result.image_pending&&!result.text_available?t('Bổ sung hình ảnh','Add illustrations'):result.available?t('↻ Nâng cấp bài học','↻ Upgrade lesson'):t('Đã cập nhật','Up to date');
  if(running){
   status.textContent=job.current===id?t('Đang cập nhật bài học… Còn '+(result.visual_pending||0)+' cụm cần kiểm tra ảnh.','Updating lesson… '+(result.visual_pending||0)+' visual reviews pending.'):t('Đang có tiến trình nâng cấp khác.','Another upgrade is running.');
   clearTimeout(timer);timer=setTimeout(refresh,2000);return;
  }
  const error=job?.errors?.find(e=>e.id===id);
  if(error&&result.lesson_version?.status!=='current'){status.textContent=error.detail;ownJob=null;return;}
  if(result.copyright_pending){
   status.textContent=t('Cần đồng bộ từ vựng và ngữ pháp với bài học Member.','Run the upgrade to synchronize vocabulary and grammar with the member lesson.');
  }else if(result.lesson_version?.status==='current'){
   status.textContent=result.image_pending?t('Nội dung đã đạt chuẩn · '+result.image_pending+' cụm có thể bổ sung/kiểm định ảnh tùy chọn.','Core lesson validated · '+result.image_pending+' optional image reviews.'):result.visual_coverage?.state==='text_only'?t('Đã rà soát; không có hình phù hợp. Từ vựng được giữ nguyên dạng chữ.','Visual review finished; no suitable illustrations. Vocabulary kept as text.'):((checked||ownJob)?t('Đã cập nhật phiên bản dữ liệu.','Data version is current.'):'');
   if(ownJob&&job?.id===ownJob&&job.vocabulary_added>0)status.textContent+=' '+t('Đã bổ sung ','Added ')+job.vocabulary_added+t(' cụm từ.',' expressions.');
   if(ownJob&&job?.id===ownJob&&((job.visual_batches||0)+(job.visual_reused||0)>0)){
    status.textContent+=' '+t('Lượt tạo ảnh: ','Image requests: ')+(job.visual_batches||0)+' · '+t('Ô ảnh mới: ','New tiles: ')+(job.visual_generated||0)+' · '+t('Ô dùng lại: ','Reused tiles: ')+(job.visual_reused||0);
   }
  }else if(!result.available){
   status.textContent=t('Cần kiểm tra dữ liệu; chưa có bản nâng cấp tự động phù hợp.','Needs review; no automatic upgrade is available.');
  }else{
   status.textContent=result.extraction_pending?t('Có '+result.vocabulary_count+' cụm; đề xuất bổ sung khoảng '+result.extraction_pending+' cụm nếu phù hợp.',''+result.vocabulary_count+' expressions; suggested coverage gap '+result.extraction_pending+'.'):result.topics_pending?t('Cần kiểm tra lại cách phân loại từ vựng theo ngữ cảnh.','Vocabulary needs contextual classification review.'):result.pending?t('Còn '+result.pending+' cụm cần bổ sung.','Pending '+result.pending+' comparisons.'):result.visual_pending?t('Còn '+result.visual_pending+' cụm cần kiểm tra ảnh.','Visual reviews pending: '+result.visual_pending+'.'):t('Có thể kiểm tra và cập nhật phiên bản.','Version can be validated and updated.');
  }
  ownJob=null;
 }
 async function refresh(){
  if(!host.isConnected)return;
  try{const result=await read();retryDelay=2000;paint(result);}
  catch(e){
   if(!host.isConnected)return;
   button.disabled=true;
   if(e.status===401||e.status===403){status.textContent=e.message;return;}
   status.textContent=t('Mất kết nối khi kiểm tra tiến trình. Đang tự kết nối lại…','Connection lost while checking progress. Reconnecting…');
   clearTimeout(timer);timer=setTimeout(refresh,retryDelay);retryDelay=Math.min(retryDelay*2,15000);
  }
 }
 button.onclick=async()=>{
  if(busy||button.disabled||!host.isConnected)return;
  busy=true;button.disabled=true;clearTimeout(timer);status.textContent=t('Đang kiểm tra phiên bản…','Checking version…');
  let result=null,error='',uncertain=false;
  try{
   result=await read();
   if(!result||result.job?.status==='running'||!result.available)return;
   let includeVisuals=false;
   if(result.text_available){
    if(!confirm(t('Chỉ hoàn thiện phần nội dung còn thiếu từ phụ đề đã lưu. Có thể phát sinh phí AI. Tiếp tục?','Complete only missing lesson content from saved captions. AI charges may apply. Continue?')))return;
   }
   if(result.image_pending){
    includeVisuals=confirm(t('Bổ sung/kiểm định hình ảnh cho '+result.image_pending+' cụm? Có thể phát sinh phí AI tạo ảnh. Chọn Hủy để giữ nguyên hình ảnh và chỉ xử lý nội dung.','Add/review illustrations for '+result.image_pending+' expressions? Image AI charges may apply. Cancel to retain existing images and process content only.'));
   }
   if(!result.text_available&&!includeVisuals)return;
   uncertain=true;const job=await request('',{ids:[id],lang:locale,include_visuals:includeVisuals});ownJob=job.id||null;
   result=await read();uncertain=false;
  }catch(e){error=e.message;}
  finally{
   busy=false;
   if(host.isConnected){
    if(uncertain){button.disabled=true;status.textContent=t('Đang xác minh trạng thái nâng cấp…','Checking upgrade status…');clearTimeout(timer);timer=setTimeout(refresh,2000);}
    else if(result)paint(result,true);else{button.disabled=true;clearTimeout(timer);timer=setTimeout(refresh,2000);}
    if(error&&!uncertain)status.textContent=error;
   }
  }
 };
 refresh();
}
window.SpeakyLessonVersion={render:renderLessonVersion,mountSingle:mountSingleLessonUpgrade};
// Administrator-only History controls. The server independently enforces role.
function mountLessonUpgrade(panel,tools,redraw,locale){
 const vi=locale==='vi',t=(a,b)=>vi?a:b;
 const all=el('button',t('Nâng cấp tất cả','Upgrade all lessons'),'primary');
 const stop=el('button',t('Dừng sau bài hiện tại','Stop after current lesson'));
 const status=el('p','','note');status.setAttribute('role','status');
 tools.append(all,stop);tools.after(status);all.disabled=true;stop.hidden=true;
 let entries=new Map(),job=null,starting=false,timer=null,lastError='',release='';
 const endpoint='/api/admin/lesson-upgrade';
 async function request(path,body){
  const response=await speakyFetch(endpoint+path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const result=await response.json();if(!response.ok)throw Error(typeof result.detail==='string'?result.detail:'Upgrade request failed');return result;
 }
 function paint(){
  const running=job?.status==='running';all.disabled=starting||running||![...entries.values()].some(x=>x.available);stop.hidden=!running;stop.disabled=!!job?.stop_requested;
  const remaining=[...entries.values()].filter(x=>x.available).length;
  status.textContent=lastError|| (job?.total ? t('Nâng cấp: ','Upgrade: ')+job.done+'/'+job.total+' · '+t('Thành công ','Updated ')+job.upgraded+' · '+t('Một phần ','Partial ')+(job.partial||0)+' · '+t('Lỗi ','Failed ')+job.failed+(running?'':job.status==='stopped'?t(' · Đã dừng',' · Stopped'):t(' · Hoàn tất',' · Finished')) : t('Bài cần nâng cấp: ','Lessons with updates: ')+remaining);
  if(job&&((job.visual_batches||0)+(job.visual_reused||0)>0))status.textContent+=' · '+t('Lượt yêu cầu ảnh: ','Image requests: ')+(job.visual_batches||0)+' · '+t('Ô mới: ','New tiles: ')+(job.visual_generated||0)+' · '+t('Ô dùng lại: ','Reused tiles: ')+(job.visual_reused||0);
  if(release)status.textContent=t('Phiên bản hệ thống ','System release ')+release+' · '+status.textContent;
  if(job?.errors?.length){status.textContent+=' · '+job.errors[0].detail;}
  redraw();
 }
 async function refresh(){
  if(!panel.isConnected)return;
  try{const result=await request('');if(!panel.isConnected)return;entries=new Map(result.lessons.map(x=>[x.id,x]));job=result.job;release=result.release_code||'';lastError='';paint();}
  catch(e){if(panel.isConnected){lastError=e.message;status.textContent=lastError;all.disabled=true;}}
  finally{if(panel.isConnected&&job?.status==='running'){clearTimeout(timer);timer=setTimeout(refresh,2000)}}
 }
 async function start(ids){
  if(starting||job?.status==='running')return;
  const selected=[...entries.values()].filter(x=>x.available&&(!ids||ids.includes(x.id)));
  const textPending=selected.some(x=>x.text_available), imagePending=selected.some(x=>x.image_pending);
  if(textPending&&!confirm(t('Hoàn thiện phần nội dung còn thiếu của các bài đã chọn? Có thể phát sinh phí AI.','Complete missing content for selected lessons? AI charges may apply.')))return;
  const includeVisuals=imagePending&&confirm(t('Bổ sung/kiểm định cả hình ảnh? Có thể phát sinh thêm phí AI. Hủy để chỉ nâng cấp nội dung.','Also add/review images? Extra AI charges may apply. Cancel to upgrade text only.'));
  if(!textPending&&!includeVisuals)return;
  starting=true;lastError='';paint();
  let rejected='';
  try{job=await request('',{ids,lang:locale,include_visuals:includeVisuals});}catch(e){rejected=e.message;}
  finally{starting=false;await refresh();if(rejected&&panel.isConnected){lastError=rejected;paint()}}
 }
 all.onclick=()=>start(null);stop.onclick=async()=>{stop.disabled=true;try{const r=await request('/stop',{});job=r.job;await refresh()}catch(e){status.textContent=e.message;stop.disabled=false}};
 refresh();
 return {decorate(info,row,x){const item=entries.get(x.id);const meta=el('div',null,'lesson-version-meta');renderLessonVersion(meta,item?.eligible?item:x.lesson_version,locale,true);if(meta.children.length)info.append(meta);const button=el('button',item?.status==='current'&&item.image_pending&&!item.text_available?t('Bổ sung ảnh','Add images'):t('Nâng cấp','Upgrade'));button.type='button';
   button.disabled=!item?.available||starting||job?.status==='running';
   if(item?.available){const hint=el('small',item.extraction_pending?t('Đề xuất bổ sung '+item.extraction_pending+' cụm','Suggested coverage gap: '+item.extraction_pending):item.topics_pending?t('Cần kiểm tra phân loại từ vựng','Vocabulary classification review needed'):item.pending?t('Còn ','Pending ')+item.pending+t(' cụm so sánh',' comparisons'):item.visual_pending?t('Còn '+item.visual_pending+' cụm cần kiểm tra ảnh','Visual reviews pending: '+item.visual_pending):t('Có bản nâng cấp','Update available'));info.append(hint);}
   else button.title=t('Không có bản nâng cấp tự động cần chạy.','No automatic upgrade is needed or available.');
   button.onclick=()=>start([x.id]);row.append(button);

 }};
}
