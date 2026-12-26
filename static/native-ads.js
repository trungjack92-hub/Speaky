/* Non-invasive Home placement. No changes to video objects, analysis or counters. */
(() => {
  'use strict';
  let campaign=null, refreshPending=false, scheduled=false, generation=0;
  const workspace=document.getElementById('workspace');
  if(!workspace)return;
  const role=()=>window.SpeakyAuth?.role?.()==='admin';
  const vi=()=>document.getElementById('vi')?.classList.contains('active');
  const tr=(en,vn)=>vi()?vn:en;
  const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
  const button=(txt,cls,action)=>{const b=el('button',cls,txt);b.type='button';b.onclick=action;return b};
  function makeAd(format,key){
    const c=campaign, card=el('article','speaky-native-ad native-ad-'+format);
    card.dataset.nativeAd=key;card.setAttribute('aria-label',tr('Advertisement','Quảng cáo'));
    const brand=el('div','native-ad-brand');
    brand.append(el('strong','',c.sponsor),el('span','native-ad-tag',c.house?tr('Speaky promotion','Giới thiệu từ Speaky'):tr('Sponsored','Được tài trợ')));
    const headline=el('h3','native-ad-title',vi()?(c.title_vi||c.title):c.title);
    const desc=el('p','native-ad-description',vi()?(c.description_vi||c.description):c.description);
    const img=el('img','native-ad-image');img.src=c.image;img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';img.onerror=()=>img.hidden=true;
    const action=el('a','native-ad-cta',c.url==='#homeSearch'?tr('Explore lessons','Khám phá bài học'):tr('Learn more','Tìm hiểu thêm'));
    action.href=c.url;
    if(c.url==='#homeSearch') action.onclick=e=>{e.preventDefault();document.getElementById('homeSearch')?.focus();};
    else {action.target='_blank';action.rel='noopener noreferrer sponsored';}
    const footer=el('div','native-ad-footer');
    if(c.url!=='#homeSearch'){try{footer.append(el('small','',new URL(c.url).hostname));}catch{}}
    footer.append(action);
    const body=el('div','native-ad-body');body.append(brand,headline);
    if(desc.textContent)body.append(desc);
    if(format==='large'){card.append(body,img,footer);}
    else {body.append(footer);card.append(body,img);}
    return card;
  }
  // Public video feed only. Small lists get a single slot between videos.
  function plan(count){
    if(count<2)return [];
    if(count<=5)return [Math.min(2,count-1)];
    const result=[];for(let i=5;i<count&&result.length<2;i+=5)result.push(i);return result;
  }
  function place(grid){
    const organic=Array.from(grid.children).filter(n=>n.matches('.home-lesson-card')&&n.querySelector('.home-cover-YouTube'));
    const existing=Array.from(grid.children).filter(n=>n.hasAttribute('data-native-ad'));
    const blocked=(Boolean(document.getElementById('homeSearch')?.value.trim())||
      Boolean(workspace.querySelector('.home-filter.active[data-filter="Saved"]')));
    const slots=campaign?.enabled&&!blocked?plan(organic.length):[];
    const signature=JSON.stringify(campaign)+'|'+vi();
    const wanted=slots.map((pos,i)=>({pos,format:campaign.format==='both'?(i%2===0?'large':'compact'):campaign.format,key:signature+'|'+pos}));
    for(const old of existing)if(!wanted.some(x=>x.key===old.dataset.nativeAd))old.remove();
    for(const slot of wanted){
      const previous=organic[slot.pos-1];
      if(previous.nextElementSibling?.dataset.nativeAd===slot.key)continue;
      for(const old of Array.from(grid.children))if(old.dataset.nativeAd===slot.key)old.remove();
      previous.after(makeAd(slot.format,slot.key));
    }
  }
  function schedule(){if(scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;reconcile();});}
  function reconcile(){
    const feed=workspace.querySelector('.home-grid');
    if(feed)place(feed);
    const header=workspace.querySelector('.home-feed-heading');
    if(header){
      const old=header.querySelector('.native-ad-admin');
      if(!role()){old?.remove();}
      else if(campaign&&!old)header.append(button(tr('Manage ads','Quản lý quảng cáo'),'native-ad-admin',edit));
    }
  }
  async function refresh(){
    if(refreshPending)return;refreshPending=true;const version=generation;
    try{
      const r=await fetch('/api/native-ads',{credentials:'same-origin',cache:'no-store'});
      if(!r.ok)throw Error('Ads unavailable');
      const data=await r.json();if(version===generation){campaign=data;schedule();}
    }catch{if(version===generation){campaign=null;schedule();}}
    finally{refreshPending=false;}
  }
  function edit(){
    if(!role()||!campaign||document.querySelector('.native-ad-dialog'))return;
    const d=el('dialog','native-ad-dialog'),form=el('form','native-ad-form');
    const heading=el('h2','',tr('Native ads','Quảng cáo'));
    const fields={},status=el('p','native-ad-status');status.setAttribute('role','status');
    const label=(name,input)=>{const l=el('label','',name);l.append(input);form.append(l);};
    form.append(heading);
    for(const [key,name] of [['enabled','Enabled'],['house','Speaky house promotion (not paid)']]){
      const inp=el('input');inp.type='checkbox';inp.checked=campaign[key];fields[key]=inp;label(name,inp);
    }
    const format=el('select');for(const value of ['both','large','compact']){const o=el('option','',value);o.value=value;format.append(o);}format.value=campaign.format;fields.format=format;label('Format',format);
    for(const [key,name] of [['sponsor','Advertiser'],['title','Headline (EN)'],['title_vi','Headline (VI)'],['description','Description (EN)'],['description_vi','Description (VI)'],['image','Image URL'],['url','Destination URL']]){
      const inp=el('input');inp.type='text';inp.value=campaign[key];fields[key]=inp;label(name,inp);
    }
    const controls=el('div','native-ad-dialog-actions'),save=el('button','native-ad-cta','Save');save.type='submit';
    controls.append(button('Cancel','native-ad-admin',()=>d.close()),save);
    form.append(status,controls);d.append(form);document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();
    form.onsubmit=async e=>{
      e.preventDefault();save.disabled=true;status.textContent='Saving…';
      const data={};for(const [key,input] of Object.entries(fields))data[key]=input.type==='checkbox'?input.checked:input.value;
      try{
        const r=await fetch('/api/admin/native-ads',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
        const result=await r.json();if(!r.ok)throw Error(typeof result.detail==='string'?result.detail:'Could not save');
        // Invalidate older reads so settings cannot revert after Save.
        generation++;campaign=result;schedule();d.close();
      }catch(err){status.textContent=err.message;}
      finally{save.disabled=false;}
    };
  }
  new MutationObserver(schedule).observe(workspace,{childList:true,subtree:true});
  document.getElementById('homeSearch')?.addEventListener('input',schedule);
  for(const id of ['vi','en'])document.getElementById(id)?.addEventListener('click',schedule);
  // Settings are small and cached in memory, no advertising network or AI call.
  refresh();setInterval(()=>{if(workspace.querySelector('.home-grid'))refresh();},60000);
  window.SpeakyNativeAds={plan};
})();
