// Normalize the legacy modules' independent palettes, including lazy styles.
(()=>{
 const converted=new WeakSet();
 function palette(value,property){
   if(value==='white')value='rgb(255, 255, 255)';
   if(value==='black')value='rgb(0, 0, 0)';
   if(value==='var(--blue)')return property==='color'?'#efcf8d':'#55452d';
   return value.replace(/rgba?\((\d+),\s*(\d+),\s*(\d+)(, [\d.]+)?\)/g,(match,r,g,b,a)=>{
     if(a && parseFloat(a.slice(1))<.5)return match;
     const light=(+r*3+g*6+ +b)/10;
     const accent=b-r>28 || (g-r>32 && b-r>5);
     const foreground=['color','fill','stroke','text-decoration-color'].includes(property);
     if(property.includes('border')||property.includes('outline'))return accent && light<195?'#b69a62':'#454347';
     if(foreground)return accent && light>70?'#efcf8d':light>65&&light<195?'#cbc6bf':'#f5f2ed';
     if(light>239)return light>251?'#242426':'#1b1b1d';
     if(light>181)return '#343234';
     if(accent)return '#55452d';
     if(light<65)return '#19191b';
     return '#453a34';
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
