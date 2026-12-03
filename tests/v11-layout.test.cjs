const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const {environment}=require('./dom.cjs');
const html=fs.readFileSync('dist/index.html','utf8'),css=fs.readFileSync('dist/css/v11.css','utf8'),doc=()=>environment(html).document;

test('V11.1: all thirteen home cards are static and expose one heading/body without hidden controls',()=>{
 const d=doc();assert.equal(d.querySelectorAll('.nx-static-card').length,13);assert.equal(d.querySelectorAll('[data-flip], [data-flip-card], [data-exclusive-flips], .nx-flip-front, .nx-flip-back').length,0);assert.doesNotMatch(d.body.textContent,/Ver detalhes|Voltar à frente|Abrir etapa/);
 for(const id of ['dores','o-que-fazemos','metodo'])for(const card of d.querySelector('#'+id).querySelectorAll('.nx-static-card')){assert.equal(card.querySelectorAll('h3').length,1);assert.ok(card.querySelector('.nx-card-copy').textContent.trim().length>30);assert.equal(card.querySelectorAll('button, a, [tabindex], [hidden], [aria-hidden]').length,0);}
});
test('V11.1: each study contains the complete source, metric, company, context, period and external link',()=>{
 const d=doc(),expected=[['study-2','Rei das Multimídias','nov/2025–fev/2026','40%','pt-br.facebook.com'],['study-6','YDUQS','jan–out/2025','23%','business.facebook.com'],['study-10','SegurLine','abr/2024–abr/2025','53%','business.facebook.com']];
 for(const [id,company,period,context,host] of expected){const c=d.querySelector('#'+id);assert.ok(c.classList.contains('nx-v11-study'));assert.equal(c.querySelector('.nx-study-source').textContent,'Estudo de mercado · fonte: Meta');assert.ok(c.querySelector('.nx-study-number'));assert.ok(c.querySelector('.nx-study-metric'));assert.equal(c.querySelector('.nx-study-company').textContent,company);assert.ok(c.querySelector('.nx-card-copy').textContent.includes(context));assert.ok(c.querySelector('.nx-study-period').textContent.includes(period));assert.match(c.querySelector('.nx-study-period').textContent,/Fonte: Meta/);const link=c.querySelector('a');assert.equal(new URL(link.getAttribute('href')).hostname,host);assert.match(link.textContent,/Consultar estudo/);assert.ok(link.getAttribute('rel').includes('noopener'));}
 assert.match(d.querySelector('#resultados .nx-v11-disclaimer').textContent,/Não são resultados de clientes da Nexus nem garantias/);
});
test('V11.1: section labels use only authorized names; differential and benefits have explicit groups',()=>{
 const d=doc();assert.deepEqual(d.querySelectorAll('.nx-section-label').map(el=>el.textContent),['O problema','O que fazemos','Como funciona','Resultados de mercado','Simulador','Nosso diferencial','O que sua empresa ganha','Perguntas frequentes']);
 assert.equal(d.querySelectorAll('.nx-difference-highlight p').length,2);assert.equal(d.querySelectorAll('.nx-responsibility-pair p').length,2);assert.equal(d.querySelector('.nx-difference-close').textContent,'Tecnologia, acompanhamento e execução.');assert.equal(d.querySelectorAll('.nx-v11-benefits .nx-check').length,6);assert.equal(d.querySelectorAll('.nx-timeline li').length,3);assert.equal(d.querySelectorAll('.nx-trust-chips .nx-check').length,3);
});
test('V11.1: calculator revenue has semantic green styling, dynamic legend and grouped actions',()=>{
 const d=doc(),results=d.querySelector('.nx-sim-results');for(const key of ['monthly','annual'])assert.ok(results.querySelector(`[data-sim-result="${key}"]`).classList.contains('nx-revenue'));
 assert.ok(results.querySelector('[data-sim-followed-label]'));assert.ok(results.querySelector('[data-sim-neglected-label]'));assert.ok(results.querySelector('.nx-sim-actions [data-sim-cta]'));assert.ok(results.querySelector('.nx-sim-actions [data-sim-whatsapp]'));assert.match(results.querySelector('.nx-sim-actions').textContent,/E tudo isso sem aumentar sua verba de anúncios/);
 assert.match(css,/\.nx-sim-results \.nx-revenue\s*\{[^}]*color:var\(--nx-positive\)/);assert.match(css,/@media\(prefers-reduced-motion:reduce\)[\s\S]*text-shadow:none/);
});
// Text-node audit excludes actual hidden content, controls and script/style text.
function visible(node){if(node.nodeType===3)return node.textContent;if(node.hidden||node.getAttribute('aria-hidden')==='true'||['SCRIPT','STYLE','NOSCRIPT'].includes(node.tagName))return '';return node.childNodes.map(visible).join('');}
test('V11.1: every approved sentence remains exposed in the home, not hidden in a back or ARIA alternative',()=>{
 const text=visible(doc().body).replace(/\s+/g,' ');for(const sentence of require('./fixtures/copy-v11.json'))assert.ok(text.includes(sentence.replace(/\s+/g,' ')),sentence);
});
function luminance(rgb){return rgb.map(x=>{const n=x/255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;}).reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0);}
const rgb=hex=>hex.match(/[a-f\d]{2}/gi).map(x=>parseInt(x,16));
function ratio(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
test('V11.1: existing success tokens exceed 4.5:1 on the tinted revenue surface in dark and both light modes',()=>{
 const tokens=fs.readFileSync('dist/css/variables.css','utf8'),positives=[...tokens.matchAll(/--nx-positive: (#[a-f\d]{6});/gi)].map(m=>rgb(m[1])),surfaces=[...tokens.matchAll(/--nx-surface: (#[a-f\d]{6});/gi)].map(m=>rgb(m[1]));assert.equal(positives.length,3);assert.equal(surfaces.length,3);
 for(let i=0;i<3;i++){const tinted=surfaces[i].map((n,c)=>n*.965+positives[i][c]*.035);assert.ok(ratio(positives[i],tinted)>=4.5,`theme ${i}: ${ratio(positives[i],tinted)}`);}
});
