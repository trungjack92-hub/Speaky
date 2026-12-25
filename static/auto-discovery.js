/* Independent read-only Trending section. No automatic lesson generation. */
(() => {
 'use strict';
 const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{11}$/.test(id);
 const storedId=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id);
 const labels={'News':'Tin tức','Sports':'Thể thao','Technology':'Công nghệ','Food & Drink':'Ẩm thực','Travel':'Du lịch','Music':'Âm nhạc','Business':'Kinh doanh','Australian English':'Tiếng Anh Úc','Science':'Khoa học','Entertainment':'Giải trí','Daily Life':'Đời sống','Workplace':'Công sở','Podcasts':'Podcast'};
 let selected='News', current=null;
 const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
 const button=(text,cls,onClick)=>{const e=node('button',cls,text);e.type='button';e.onclick=onClick;return e};
 function mount(host,locale,callbacks){
  dispose();
  const vi=locale==='vi',t=(en,vn)=>vi?vn:en;
  const admin=()=>window.SpeakyAuth?.role()==='admin';
  const state={host,controller:new AbortController(),timer:null,result:null,loading:false,choosing:false};
  current=state;
  const live=()=>current===state&&host.isConnected;
  const header=node('div','discovery-header'),title=node('h2','',t('Trending Now','Đang thịnh hành')),source=node('small','discovery-source','YouTube');
  header.append(title,source);
  const filters=node('div','home-filters discovery-filters'),status=node('p','discovery-status'),grid=node('div','discovery-grid');
  status.setAttribute('role','status');
  host.append(header,filters,status,grid);
  const duration=n=>Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
  const formatTime=n=>new Date(n*1000).toLocaleString(vi?'vi-VN':'en-AU',{dateStyle:'short',timeStyle:'short'});
  async function choose(item,topic,control){
   if(!admin()||!live()||state.choosing)return;
   state.choosing=true;control.disabled=true;
   try{
    const response=await fetch('/api/admin/discovery/select',{method:'POST',credentials:'same-origin',signal:state.controller.signal,
         headers:{'Content-Type':'application/json'},body:JSON.stringify({video_id:item.video_id,topic})});
    const d=await response.json();
    if(!response.ok)throw Error(typeof d.detail==='string'?d.detail:t('Selection failed.','Không chọn được video.'));
    if(!live())return;
    if(storedId(d.history_id)){
     const lessonResponse=await fetch('/api/history/'+encodeURIComponent(d.history_id),{credentials:'same-origin',signal:state.controller.signal});
     const lesson=await lessonResponse.json();
     if(!lessonResponse.ok)throw Error(typeof lesson.detail==='string'?lesson.detail:t('Could not open lesson.','Không mở được bài học.'));
     if(live())callbacks.open(lesson,d.history_id);
    }else if(d.url==='https://www.youtube.com/watch?v='+item.video_id&&d.topic===topic)callbacks.prepare({url:d.url,topic});
    else throw Error(t('Invalid selection.','Video được chọn không hợp lệ.'));
   }catch(e){if(live())status.textContent=e.message;}
   finally{state.choosing=false;control.disabled=false;}
  }
  function draw(){
   if(!live()||!state.result)return;
   const d=state.result,categories=Array.isArray(d.categories)?d.categories.filter(c=>c&&Object.hasOwn(labels,c.name)):[];
   const hasVideos=categories.some(c=>Array.isArray(c.items)&&c.items.length);
   host.hidden=!admin()&&!d.configured&&!hasVideos;
   filters.replaceChildren();grid.replaceChildren();
   if(!categories.some(c=>c.name===selected))selected=categories[0]?.name||'News';
   for(const c of categories){
    const b=button(vi?labels[c.name]:c.name,'home-filter',()=>{selected=c.name;draw()});
    b.classList.toggle('active',selected===c.name);b.setAttribute('aria-pressed',String(selected===c.name));filters.append(b);
   }
   const category=categories.find(c=>c.name===selected),items=Array.isArray(category?.items)?category.items.slice(0,5):[];
   let message=category?.updated_at?t('Updated: ','Cập nhật: ')+formatTime(category.updated_at):t('Waiting for first update.','Đang chờ cập nhật lần đầu.');
   if(category?.updated_at&&Date.now()/1000-category.updated_at>12*3600+300)message+=t(' · Previous list',' · Danh sách cũ');
   if(d.next_refresh)message+=t(' · Next scan: ',' · Lần quét tiếp: ')+formatTime(d.next_refresh);
   if(d.running)message+=t(' · Updating…',' · Đang cập nhật…');
   if(admin()&&!d.configured)message=t('Set YOUTUBE_DATA_API_KEY on Railway to enable automatic discovery.','Thêm YOUTUBE_DATA_API_KEY trên Railway để bật tự động tìm video.');
   else if(admin()&&d.error)message+=t(' · YouTube fetch error: ',' · Lỗi lấy danh sách YouTube: ')+d.error;
   if(!items.length&&category?.updated_at)message+=t(' · No eligible recent videos.',' · Chưa có video mới phù hợp.');
   status.textContent=message;
   for(const item of items){
    if(!validId(item?.video_id)||typeof item.title!=='string')continue;
    const url='https://www.youtube.com/watch?v='+item.video_id;
    const card=node('article','discovery-card'),cover=node('a','home-cover discovery-cover');
    cover.href=url;cover.target='_blank';cover.rel='noopener noreferrer';cover.setAttribute('aria-label',t('Watch on YouTube: ','Xem trên YouTube: ')+item.title);
    cover.append(node('span','home-cover-symbol discovery-play','▶'));
    const img=node('img','home-thumbnail');img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';img.onerror=()=>img.remove();img.src='https://i.ytimg.com/vi/'+item.video_id+'/hqdefault.jpg';cover.append(img);
    if(Number.isInteger(item.duration)&&item.duration>0)cover.append(node('span','home-length',duration(item.duration)));
    const info=node('div','home-card-info'),link=node('a','home-card-title discovery-title',item.title);
    link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.title=item.title;
    const views=typeof item.views==='number'?new Intl.NumberFormat(vi?'vi-VN':'en-AU',{notation:'compact'}).format(item.views)+t(' views',' lượt xem'):'';
    const meta=node('small','home-card-meta',[item.channel,views].filter(Boolean).join(' · '));
    const published=callbacks.publication?.(item.video_id);
    info.append(link,meta);
    if(storedId(published))info.append(button(t('Open lesson','Mở bài học'),'home-action discovery-action',()=>callbacks.openPublished(published)));
    else if(admin()){
     const control=button(t('Select video','Chọn video'),'home-primary discovery-action',()=>choose(item,selected,control));
     info.append(control);
    }else info.append(node('small','home-card-meta',t('No community lesson yet','Chưa có bài học cộng đồng')));
    card.append(cover,info);grid.append(card);
   }
  }
  async function load(){
   if(!live()||state.loading)return;
   state.loading=true;
   try{
    const response=await fetch('/api/discovery',{credentials:'same-origin',cache:'no-store',signal:state.controller.signal});
    const d=await response.json();if(!response.ok)throw Error(t('Discovery unavailable','Không tải được danh sách'));
    if(live()){state.result=d;draw();}
   }catch(e){if(live()){host.hidden=!admin()&&!state.result;status.textContent=e.message;}}
   finally{
    state.loading=false;
    if(live())state.timer=setTimeout(load,60000);
   }
  }
  load();return draw;
 }
 function dispose(){
  if(!current)return;
  current.controller.abort();clearTimeout(current.timer);current=null;
 }
 window.SpeakyAutoDiscovery={mount,dispose};
})();
