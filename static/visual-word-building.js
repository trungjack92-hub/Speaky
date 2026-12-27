/* Passive rendering: only the existing administrator upgrade job creates art. */
(function(){
 'use strict';
 const make=(tag,cls,content)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(content)node.textContent=content;return node;};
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
  const strip=make('figure','visual-word-strip');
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
    tile.append(item.link);images.push(item.image);
   }
   tile.append(make('strong','',t.label),make('span','',vi?t.vi:t.en));
   if(i){const op=make('span','visual-word-operator',v.mode==='sequence'?'→':i===v.tiles.length-1?'=':'+');op.setAttribute('aria-hidden','true');tile.append(op);}
   labels.append(tile);
  });
  strip.append(labels);
  // The action row retains its full width. The phrase and image strip share
  // one row on wide screens, and stack inside narrow split-view panels.
  const top=main.querySelector('.youtube-vocab-top');
  const body=make('div','visual-word-body');
  const text=make('div','visual-word-text');
  [...main.children].filter(node=>node!==top).forEach(node=>text.append(node));
  body.append(text,strip);main.append(body);
  card.classList.add('has-visual-building');
  images.forEach(image=>image.addEventListener('error',()=>{
   if(v.version===1){strip.remove();body.classList.add('visual-word-unavailable');}
   else{image.removeAttribute('src');image.parentElement.disabled=true;image.classList.add('visual-word-tile-unavailable');}
  },{once:true}));
 }
 window.SpeakyVisualWordBuilding={mount};
})();
