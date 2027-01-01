/* Passive rendering: only the existing administrator upgrade job creates art. */
(function(){
 'use strict';
 const make=(tag,cls,content)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(content)node.textContent=content;return node;};
 // V4.1: evaluate the whole lesson before rendering; no API, review flag,
 // image request, change to stored vocabulary, or manual upgrade required.
 const canonical=value=>(String(value??'').normalize('NFKC').toLowerCase().replace(/’/g,"'").match(/[\p{L}\p{N}]+(?:['-][\p{L}\p{N}]+)*/gu)||[]).join(' ');
 const wrappers=new Set(["i think it probably looks like","i think it looks like","i think it is","i think it s","i think it's","it probably looks like","it looks like","it was","it is"]);
 const subjectWrapper=/^(?:(?:visually|honestly|personally|actually|apparently|to me) )?(?:it|this|that|he|she|they|you|we|i)(?: (?:probably|certainly|really|actually|definitely))?$/;
 const verbalUnit=/^(?:look(?:s|ed)?|sound(?:s|ed)?|feel(?:s|t)?|seem(?:s|ed)?|appear(?:s|ed)?|taste(?:s|d)?|smell(?:s|ed)?) /;
 function duplicateTarget(word,words){
  const p=canonical(word?.phrase);
  const matches=[];
  for(const target of words){
   const q=canonical(target?.phrase);
   if(!q||q===p||q.split(' ').length<2)continue;
   if(p==='pile of rubbish'&&q==='a pile of rubbish'){matches.push([0,target.phrase]);continue;}
   if(p==='a pile of rubbish'&&q==='pile of rubbish')continue;
   if(!p.endsWith(' '+q))continue;
   const prefix=p.slice(0,-q.length-1);
   if(wrappers.has(prefix)||(verbalUnit.test(q)&&subjectWrapper.test(prefix)))matches.push([q.split(' ').length,target.phrase]);
  }
  matches.sort((a,b)=>a[0]-b[0]||String(a[1]).toLowerCase().localeCompare(String(b[1]).toLowerCase()));
  return matches[0]?.[1]||null;
 }
 function visibleWords(words){
  const seen=new Set(),available=new Set(words.map(w=>w?.phrase));
  const learning=new Set(words.filter(w=>w?.phrase).map(w=>canonical(w.phrase)));
  return words.filter(word=>{
   if(!word||typeof word.phrase!=='string')return false;
   const chunks=word.chunk_review_v52;
   if(chunks?.version===1&&chunks.decision==='split'&&Array.isArray(chunks.children)&&chunks.children.length&&chunks.children.every(p=>learning.has(canonical(p))))return false;
   if(duplicateTarget(word,words))return false;
   const review=word.visual_review;
   // Keep existing AI duplicate decisions when the canonical card remains.
   if(review?.version===4&&review.duplicate_of&&review.duplicate_of!==word.phrase&&available.has(review.duplicate_of))return false;
   const key=JSON.stringify([canonical(word.phrase),String(word.meaning??'').trim().toLowerCase()]);
   if(seen.has(key))return false;seen.add(key);return true;
  });
 }
 function openImage(word,asset,tiles,vi){
  const old=document.querySelector('.visual-word-lightbox');if(old){old.close();old.remove();}
  const active=document.activeElement;
  const modal=make('dialog','visual-word-lightbox');
  const close=make('button','visual-word-lightbox-close','×');close.type='button';close.setAttribute('aria-label',vi?'Đóng':'Close');
  close.onclick=()=>modal.close();
  const head=make('h2','',word.phrase);head.id='visual-word-modal-title';modal.setAttribute('aria-labelledby',head.id);
  const image=make('img','visual-word-lightbox-image');image.src='/api/visual-word-building/'+asset;image.alt=tiles.map(t=>t.label).join(' / ');
  image.addEventListener('error',()=>{image.replaceWith(make('p','',vi?'Không tải được ảnh.':'Image unavailable.'));},{once:true});
  const labels=make('div','visual-word-lightbox-labels');
  tiles.forEach(t=>{const label=make('div','');label.append(make('strong','',t.label),make('p','',vi?t.vi:t.en));labels.append(label);});
  modal.append(close,head,make('p','visual-word-lightbox-meaning',word.meaning||''),image,labels);
  modal.addEventListener('click',e=>{if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close();}});
  modal.addEventListener('close',()=>{modal.remove();if(active?.isConnected)active.focus();},{once:true});
  document.body.append(modal);modal.showModal();close.focus();
 }
 function mount(word,main,card,locale){
  const v=word?.visual_building;
  if(!v||![1,2,3].includes(v.version)||(v.version===1&&!(/^[a-f0-9]{32}$/).test(v.asset))||!Array.isArray(v.tiles)||v.tiles.length<1||v.tiles.length>4||!['equation','sequence','single'].includes(v.mode)|| (v.mode==='single'?(v.version!==3||v.tiles.length!==1):v.tiles.length<2))return;
  if(v.mode==='equation'&&v.tiles.length<3)return;
  if(!v.tiles.every(t=>t&&typeof t.label==='string'&&typeof t.vi==='string'&&typeof t.en==='string'))return;
  if(v.version!==1&&!v.tiles.every(t=>typeof t.asset==='string'&&/^[a-f0-9]{32}$/.test(t.asset)))return;
  const vi=locale==='vi';
  const strip=make('figure','visual-word-strip visual-word-count-'+v.tiles.length);
  const imageFor=(asset,alt,tiles)=>{
   const link=make('button','visual-word-image-link');link.type='button';
   link.onclick=()=>openImage(word,asset,tiles,vi);
   link.setAttribute('aria-label',(vi?'Mở hình minh họa: ':'Open illustration: ')+alt);
   const image=make('img','visual-word-image');
   image.alt=alt;image.loading='lazy';image.decoding='async';image.src='/api/visual-word-building/'+asset;
   link.append(image);
   return {link,image};
  };
  const images=[];
  if(word.visual_meaning_v60?.version===6&&v.version!==1&&v.tiles.length>1){
   if(word.visual_meaning_v60.composition_revision===1&&word.visual_meaning_v60.contrast_method==='composition'&&v.mode==='equation')strip.classList.add('visual-meaning-composition');
   else if(word.visual_meaning_v60.contrast_revision===1&&word.visual_meaning_v60.contrast_method==='contrast')strip.classList.add('visual-meaning-sequence','visual-meaning-contrast');
   else if(word.visual_meaning_v60.kind==='abstract')strip.classList.add('visual-meaning-sequence');
  }
  if(v.version===1){
   const item=imageFor(v.asset,v.tiles.map(t=>t.label+' — '+(vi?t.vi:t.en)).join('; '),v.tiles);
   strip.append(item.link);images.push(item.image);
  }else strip.classList.add('visual-word-strip-v2');
  const labels=make('figcaption','visual-word-labels');
  labels.style.setProperty('--visual-columns',String(v.tiles.length));
  v.tiles.forEach((t,i)=>{
   const tile=make('div','visual-word-label');
   if(v.version!==1){
    const item=imageFor(t.asset,t.label+' — '+(vi?t.vi:t.en),[t]);
    if(v.tiles.length===1){
     // Size the outer frame to the actual image aspect ratio; preserve the
     // whole picture, including portrait and before/after storytelling art.
     const fit=()=>{
      if(item.image.naturalWidth>0&&item.image.naturalHeight>0){
       const aspect=item.image.naturalWidth/item.image.naturalHeight;
       const portrait=aspect<1;
       card.dataset.visualShape=portrait?'portrait':'landscape';
       const width=Math.min(560,(portrait?360:340)*aspect);
       card.style.setProperty('--visual-natural-width',width+'px');
      }
     };
     item.image.addEventListener('load',fit,{once:true});
     if(item.image.complete)fit();
    }
    tile.append(item.link);images.push(item.image);
   }
   // The full phrase and its meaning are already in the card header.
   // Keep distinct component captions, and keep all labels in the lightbox.
   const anchored=word.visual_meaning_v60?.anchor_revision===1&&i===v.tiles.length-1&&t.label===word.phrase.trim();
   if(anchored)tile.classList.add('visual-target-anchor');
   const duplicateCaption=!anchored&&v.tiles.length===1&&canonical(t.label)===canonical(word.phrase);
   if(!duplicateCaption){
    tile.append(make('strong','',t.label),make('span','',vi?t.vi:t.en));
   }else strip.classList.add('visual-no-caption');
   labels.append(tile);
  });
  strip.append(labels);
  // The caller owns the card body: full-width title first, then photo
  // and comparison. A single tile gets an adaptive two-column layout.
  card.classList.add('has-visual-building');
  card.dataset.visualCount=String(v.tiles.length);
  if(v.tiles.length===1&&!card.dataset.visualShape)card.dataset.visualShape='landscape';
  images.forEach(image=>image.addEventListener('error',()=>{
   if(v.version===1||v.tiles.length===1){strip.remove();card.classList.remove('has-visual-building');delete card.dataset.visualCount;delete card.dataset.visualShape;}
   else{image.removeAttribute('src');image.parentElement.disabled=true;image.classList.add('visual-word-tile-unavailable');}
  },{once:true}));
  return strip;
 }
 window.SpeakyVisualWordBuilding={mount,visibleWords,duplicateTarget};
})();
