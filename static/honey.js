// Normalize the legacy modules' independent palettes, including lazy styles.
(()=>{
 const converted=new WeakSet();
 const ink='#191817', muted='#57534e', white='#fff', surface='#faf9f6';
 const accentInk='#644818', honey='#f5dfa7', honeySoft='#fbf3dc', border='#e6e1d7';
 function palette(value,property){
   const foreground=['color','fill','stroke','text-decoration-color'].includes(property);
   if(value==='var(--blue)')return foreground?accentInk:honey;
   if(value==='white')value='rgb(255, 255, 255)';
   if(value==='black')value='rgb(0, 0, 0)';
   return value.replace(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/g,(match,red,green,blue,alpha)=>{
     const r=Number(red), g=Number(green), b=Number(blue);
     if(alpha!==undefined && Number(alpha)<.5)return match;
     const light=r*.3+g*.6+b*.1;
     const accent=b-r>28 || (g-r>32 && b-r>5);
     const warm=r-b>35 && g-b>20;
     const redTone=r-g>55 && r-b>30;
     const greenTone=g-r>35 && g-b>30;
     if(property.includes('border')||property.includes('outline'))return accent||warm?'#d9bd81':border;
     if(foreground){
       if(redTone)return '#992f38';
       if(greenTone)return '#256044';
       if(accent||warm)return accentInk;
       return light>80&&light<180?muted:ink;
     }
     if(redTone)return '#fbe6e7';
     if(greenTone)return '#e8f4e9';
     if(accent||warm)return light<195?honey:honeySoft;
     return light>250?white:surface;
   });
 }
 function apply(rules){
   for(const rule of rules){
     if(rule.cssRules)apply(rule.cssRules);
     const s=rule.style;
     if(!s)continue;
     for(const prop of Array.from(s)){
       if(!/(color|^background-image$|^fill$|^stroke$)/.test(prop))continue;
       const value=s.getPropertyValue(prop);
       const next=palette(value,prop);
       if(value!==next)s.setProperty(prop,next,s.getPropertyPriority(prop));
     }
   }
 }
 function update(){
   for(const sheet of document.styleSheets){
     if(converted.has(sheet)||sheet.href?.includes('/honey.css')||sheet.href?.includes('/bee-clips.css'))continue;
     try{apply(sheet.cssRules);converted.add(sheet)}catch{/* cross-origin */}
   }
 }
 update();
 new MutationObserver(update).observe(document.head,{childList:true});
 document.addEventListener('load',e=>{if(e.target.tagName==='LINK')update()},true);
 if(location.search==='?join=clips')window.SpeakyAuth?.ready.then(()=>window.SpeakyAuth.require());
})();
