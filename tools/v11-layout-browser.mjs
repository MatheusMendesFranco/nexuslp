// Local screenshot/a11y audit. Never visits production; all non-local requests are blocked.
import {createRequire} from 'node:module';import {mkdir,writeFile,readFile} from 'node:fs/promises';import {gzipSync} from 'node:zlib';import assert from 'node:assert/strict';
const require=createRequire(process.env.NEXUS_QA_PACKAGE||'C:/Users/mathe/dev/nexus-crm/apps/web/package.json');const {chromium}=require('@playwright/test');const AxeBuilder=require('@axe-core/playwright').default;
const base=process.env.NEXUS_QA_URL||'http://127.0.0.1:8080',out=process.env.NEXUS_QA_OUTPUT,stage=process.argv[2];assert.ok(['antes','depois'].includes(stage));assert.ok(out);assert.ok(['127.0.0.1','localhost'].includes(new URL(base).hostname));await mkdir(out,{recursive:true});
const ids=['inicio','dores','o-que-fazemos','metodo','resultados','simulador','diferencial','ganhos','contato','duvidas'];
const html=await readFile('dist/index.html','utf8'),assets=[...new Set([...html.matchAll(/(?:href|src)="(\/(?:css|js)\/[^"?]+)(?:\?[^" ]*)?"/g)].map(m=>m[1]))];
const sizes={html:{bytes:Buffer.byteLength(html),gzip:gzipSync(html).length},css:{bytes:0,gzip:0},js:{bytes:0,gzip:0}};for(const file of assets){const b=await readFile('dist'+file);const group=file.startsWith('/css/')?'css':'js';sizes[group].bytes+=b.length;sizes[group].gzip+=gzipSync(b).length;}
const browser=await chromium.launch({headless:true}),report={stage,sizes,views:[],errors:[],sections:[]};
try{
 for(const [w,h] of [[1440,900],[390,844]])for(const theme of ['dark','light']){
  const context=await browser.newContext({viewport:{width:w,height:h},colorScheme:theme});await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.fulfill({status:200,contentType:'application/javascript',body:'/* blocked external request */'}));const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));await page.goto(base+'/?nxdebug');await page.evaluate(()=>document.fonts.ready);await page.waitForFunction(()=>!!window.NEXUS?.field);await page.waitForTimeout(300);const reject=page.locator('[data-consent=reject]').first();if(await reject.isVisible())await reject.click();
  if(stage==='depois'){const visible=(await page.evaluate(()=>{function sourceText(node){if(node.nodeType===3)return node.textContent;if(node.hidden||node.getAttribute('aria-hidden')==='true'||['SCRIPT','STYLE','NOSCRIPT'].includes(node.tagName))return '';return [...node.childNodes].map(sourceText).join('');}return sourceText(document.body);})).replace(/\s+/g,' ');for(const sentence of JSON.parse(await readFile('tests/fixtures/copy-v11.json','utf8')))assert.ok(visible.includes(sentence.replace(/\s+/g,' ')),sentence);const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();report.views.push({w,h,theme,violations:axe.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)}))});}
  for(const id of ids){await page.locator('#'+id).evaluate(el=>scrollTo({top:el.getBoundingClientRect().top+scrollY-96,behavior:'instant'}));await page.waitForTimeout(260);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,id+' '+w+' '+theme);
   if(theme==='dark'||id==='simulador')await page.screenshot({path:out+`/06-${stage}-${id}-${w}-${theme}.png`});
   if(stage==='depois'){
    const label=page.locator('#'+id+' .nx-section-label');if(await label.count())assert.equal(await label.evaluate(el=>getComputedStyle(el).textAlign),'left',id+' label alignment');const title=page.locator('#'+id+' .nx-h2, #'+id+' h1').first();const opacity=await title.evaluate(el=>Number(getComputedStyle(el).opacity));assert.ok(opacity>.9,id+' title reveal');
    report.sections.push({id,w,theme,titleOpacity:opacity});
   }
  }
  if(stage==='depois'){
   await page.locator('.nx-sim-results').screenshot({path:out+`/06-${stage}-simulador-painel-${w}-${theme}.png`});await page.locator('#study-2').screenshot({path:out+`/06-${stage}-estudo-card-${w}-${theme}.png`});await page.locator('#simulador').scrollIntoViewIfNeeded();const green=await page.locator('[data-sim-result=monthly]').evaluate(el=>({color:getComputedStyle(el).color,background:getComputedStyle(el).backgroundColor,shadow:getComputedStyle(el).textShadow}));report.views.at(-1).revenue=green;
   const field=await page.evaluate(()=>({live:document.documentElement.classList.contains('nx-live'),width:document.querySelector('canvas').width,finite:[...window.NEXUS_DEBUG.X,...window.NEXUS_DEBUG.Y].every(Number.isFinite)}));assert.ok(field.live&&field.width>0&&field.finite);report.views.at(-1).field=field;
  }
  await context.close();
 }
 assert.equal(report.errors.length,0);if(stage==='depois')assert.ok(report.views.every(v=>v.violations.length===0),'axe violations');
}finally{await browser.close();await writeFile(out+`/06-${stage}-qa.json`,JSON.stringify(report,null,2)+'\n');}
console.log(JSON.stringify({stage,sizes,views:report.views,errors:report.errors}));
