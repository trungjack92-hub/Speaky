// Administrator-only History controls. The server independently enforces role.
function mountLessonUpgrade(panel,tools,redraw,locale){
 const vi=locale==='vi',t=(a,b)=>vi?a:b;
 const all=el('button',t('Nâng cấp tất cả','Upgrade all lessons'),'primary');
 const stop=el('button',t('Dừng sau bài hiện tại','Stop after current lesson'));
 const status=el('p','','note');status.setAttribute('role','status');
 tools.append(all,stop);tools.after(status);all.disabled=true;stop.hidden=true;
 let entries=new Map(),job=null,starting=false,timer=null,lastError='';
 const endpoint='/api/admin/lesson-upgrade';
 async function request(path,body){
  const response=await speakyFetch(endpoint+path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const result=await response.json();if(!response.ok)throw Error(typeof result.detail==='string'?result.detail:'Upgrade request failed');return result;
 }
 function paint(){
  const running=job?.status==='running';all.disabled=starting||running||![...entries.values()].some(x=>x.available);stop.hidden=!running;stop.disabled=!!job?.stop_requested;
  const remaining=[...entries.values()].filter(x=>x.available).length;
  status.textContent=lastError|| (job?.total ? t('Nâng cấp: ','Upgrade: ')+job.done+'/'+job.total+' · '+t('Thành công ','Updated ')+job.upgraded+' · '+t('Một phần ','Partial ')+(job.partial||0)+' · '+t('Lỗi ','Failed ')+job.failed+(running?'':job.status==='stopped'?t(' · Đã dừng',' · Stopped'):t(' · Hoàn tất',' · Finished')) : t('Bài cần nâng cấp: ','Lessons with updates: ')+remaining);
  if(job?.errors?.length){status.textContent+=' · '+job.errors[0].detail;}
  redraw();
 }
 async function refresh(){
  if(!panel.isConnected)return;
  try{const result=await request('');if(!panel.isConnected)return;entries=new Map(result.lessons.map(x=>[x.id,x]));job=result.job;lastError='';paint();}
  catch(e){if(panel.isConnected){lastError=e.message;status.textContent=lastError;all.disabled=true;}}
  finally{if(panel.isConnected&&job?.status==='running'){clearTimeout(timer);timer=setTimeout(refresh,2000)}}
 }
 async function start(ids){
  if(starting||job?.status==='running')return;
  if(!confirm(t('Chỉ bổ sung so sánh từ vựng còn thiếu. Có thể phát sinh chi phí AI. Tiếp tục?','Add missing vocabulary comparisons only. AI charges may apply. Continue?')))return;
  starting=true;lastError='';paint();
  let rejected='';
  try{job=await request('',{ids,lang:locale});}catch(e){rejected=e.message;}
  finally{starting=false;await refresh();if(rejected&&panel.isConnected){lastError=rejected;paint()}}
 }
 all.onclick=()=>start(null);stop.onclick=async()=>{stop.disabled=true;try{const r=await request('/stop',{});job=r.job;await refresh()}catch(e){status.textContent=e.message;stop.disabled=false}};
 refresh();
 return {decorate(info,row,x){const item=entries.get(x.id);if(!item?.eligible)return;
   if(item.available){const hint=el('small',item.pending?t('Còn ','Pending ')+item.pending+t(' cụm so sánh',' comparisons'):t('Có bản nâng cấp','Update available'));info.append(hint);const button=el('button',t('Nâng cấp','Upgrade'));button.disabled=starting||job?.status==='running';button.onclick=()=>start([x.id]);row.append(button);}
   else info.append(el('small',t('Đã cập nhật · V','Up to date · V')+item.version));
 }};
}
