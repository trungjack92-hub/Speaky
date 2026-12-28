/* Browser fixture for the exact shared hub layout and selectors. */
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:1500,height:900}});
  await page.setContent('<body class="speaky-hub-ui"><header>Header</header><main><div id="speakyShell"><div id="workspace" class="hub-study-layout"><div class="hub-study-creator"><div>Lesson title</div><div class="youtube-clip-media"><iframe id="youtubePlayer"></iframe></div></div><section id="results"><nav class="result-tabs"><button>Overview</button></nav><div class="result-panel" data-study-tab="vocabulary"><div class="youtube-vocab-navigator"><div class="youtube-vocab-tools"></div><div class="youtube-vocab-scroll"><p>Lesson material</p></div><nav class="youtube-vocab-navigation">Previous / Next</nav></div></div><div class="lesson-discussion">Discussion</div></section></div></div></main></body>');
  await page.addStyleTag({content:'body{margin:0}main{width:80%}#workspace{display:block}iframe{width:100%;aspect-ratio:16/9;border:0}.result-panel{background:#fff;min-height:100px}'});
  for(const file of ['static/hub-transcript-split-v1.css','static/visual-word-building.css','static/copyright-checker-v1.css'])await page.addStyleTag({content:fs.readFileSync(file,'utf8')});
  const pane=page.locator('.result-panel'),player=page.locator('#youtubePlayer');
  await page.evaluate(()=>window.testPlayer=document.querySelector('#youtubePlayer'));
  let expected;
  for(const tab of ['vocabulary','overview','grammar']){
   await pane.evaluate((e,t)=>e.dataset.studyTab=t,tab);
   const v=await player.boundingBox(),p=await pane.boundingBox();
   assert(v.x<p.x&&Math.abs(v.y-p.y)<2,'desktop side by side');
   if(expected)assert(Math.abs(v.width-expected)<1,'stable player width');
   expected=v.width;
   assert(await player.evaluate(e=>e===window.testPlayer),'same iframe');
  }
  await page.setViewportSize({width:700,height:800});
  const v=await player.boundingBox(),p=await pane.boundingBox();
  assert(p.y>=v.y+v.height,'mobile stacked');
  console.log('Vocabulary, Overview, Grammar: shared desktop columns, mobile stack, same iframe.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
