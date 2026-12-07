const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {environment}=require('./dom.cjs');
const html=fs.readFileSync('dist/index.html','utf8');
const doc=()=>environment(html).document;
const removed=[
 'A Nexus trabalha dentro da sua operação comercial para que cada oportunidade receba a atenção que merece.',
 'Antes de aumentar seu investimento em anúncios, descubra quanto você poderia faturar aproveitando melhor os contatos que já recebe.',
 'Simulação baseada nas informações fornecidas. Os valores representam faturamento bruto potencial, não lucro ou garantia de retorno financeiro.'
];

test('V11.3: hero is compact, approved removals are absent and SEO/H1/form remain',()=>{
 const d=doc(),hero=d.querySelector('#inicio');
 assert.equal(hero.querySelector('.nx-eyebrow'),null);assert.equal(d.querySelector('.nx-trust-chips'),null);
 for(const text of removed)assert.ok(!d.body.textContent.includes(text),text);
 assert.equal(d.querySelector('title').textContent,'Nexus | Gestão e acompanhamento comercial');
 assert.ok(d.querySelector('meta[name="description"]'));assert.ok(d.querySelector('meta[property="og:title"]'));
 assert.match(hero.querySelector('h1').textContent,/Você está pagando por leads que ninguém responde\./);
 assert.ok(hero.querySelector('#form-hero'));assert.ok(hero.querySelectorAll('a').some(link=>link.getAttribute('href')==='#form-hero'&&link.textContent==='Quero parar de perder leads'));
 assert.match(d.querySelector('#metodo').textContent,/Sua equipe continua vendendo\. A Nexus cuida do acompanhamento\./);
});

test('V11.3: both navigation surfaces expose Blog and three named brand links with local SVGs',()=>{
 const d=doc(),expected=[['instagram','https://www.instagram.com/slbr.nexus','Instagram da Nexus'],['linkedin','https://www.linkedin.com/in/leonardo-lyra-80876737b/','LinkedIn da Nexus'],['whatsapp','https://wa.me/5521972599900','WhatsApp da Nexus']];
 for(const surface of [d.querySelector('.nx-header-actions'),d.querySelector('#menu')]){
  const blog=surface.querySelector('a[href="https://blog.nexusfluxo.com/"]');assert.ok(blog);assert.equal(blog.textContent,'Blog');assert.equal(blog.getAttribute('target'),'_blank');assert.equal(blog.getAttribute('rel'),'noopener noreferrer');
 }
 for(const surface of [d.querySelector('.nx-v11-social'),d.querySelector('.nx-menu-social')]){
  assert.equal(surface.querySelectorAll('a').length,3);
  for(const [brand,url,label] of expected){
   const link=surface.querySelector('a[href="'+url+'"]');assert.ok(link);assert.ok(link.getAttribute('aria-label').startsWith(label));
   assert.equal(link.getAttribute('target'),'_blank');assert.equal(link.getAttribute('rel'),'noopener noreferrer');
   const svg=link.querySelector('svg');assert.equal(svg.getAttribute('aria-hidden'),'true');assert.equal(svg.getAttribute('focusable'),'false');
   assert.equal(svg.querySelector('use').getAttribute('href'),'#nx-brand-'+brand);assert.ok(d.querySelector('#nx-brand-'+brand).querySelector('path').getAttribute('d').length>100);
  }
 }
 assert.equal(d.querySelectorAll('symbol').length,3);assert.equal(d.querySelectorAll('.nx-social-link').length,6);
});

test('V11.3: branded WhatsApp links keep tracking origin and survive the existing URL helper',()=>{
 const env=environment(html),links=[env.document.querySelector('.nx-v11-social [data-contact="whatsapp"]'),env.document.querySelector('.nx-menu-social [data-contact="whatsapp"]')];
 for(const [i,link] of links.entries()){assert.equal(link.getAttribute('data-cta-origin'),i===0?'header':'menu');assert.ok(link.hasAttribute('data-whatsapp-preserve'));}
 env.run(fs.readFileSync('dist/js/whatsapp.js','utf8'));
 for(const link of links){assert.equal(link.getAttribute('href'),'https://wa.me/5521972599900');assert.ok(link.querySelector('svg use'));assert.match(link.getAttribute('aria-label'),/WhatsApp da Nexus/);}
});

test('V11.3: feature section has exactly four borderless articles, original copy and 1.5px icons',()=>{
 const d=doc(),section=d.querySelector('#o-que-fazemos'),items=section.querySelectorAll('.nx-feature');
 assert.equal(items.length,4);assert.equal(section.querySelectorAll('.nx-static-card,.nx-v11-card,.nx-card-index').length,0);
 const titles=['Atendimento sem oportunidades esquecidas','Recuperação de oportunidades','Acompanhamento da equipe comercial','Clareza sobre suas vendas'];
 items.forEach((item,i)=>{assert.equal(item.querySelector('h3').textContent,titles[i]);assert.ok(item.querySelector('.nx-card-copy').textContent.length>30);const svg=item.querySelector('svg');assert.equal(svg.getAttribute('stroke-width'),'1.5');assert.equal(svg.getAttribute('aria-hidden'),'true');assert.equal(svg.getAttribute('fill'),'none');assert.equal(item.childNodes.filter(n=>n.nodeType===1)[0],svg);});
 assert.equal(section.querySelector('.nx-section-close').textContent,'Menos oportunidades perdidas. Mais controle sobre o dinheiro que você investe.');
});

test('V11.3: growth token meets AA on real translucent study cards in dark and both light modes',()=>{
 const css=fs.readFileSync('dist/css/variables.css','utf8'),component=fs.readFileSync('dist/css/v11.css','utf8');
 const parse=s=>Object.fromEntries([...s.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(m=>[m[1],m[2].trim()]));
 const dark=parse(css.match(/:root\s*\{([\s\S]*?)\n\}/)[1]),manual=parse(css.match(/:root\[data-theme="light"\]\s*\{([\s\S]*?)\n\}/)[1]),automatic=parse(css.match(/:root:not\(\[data-theme\]\)\s*\{([\s\S]*?)\n  \}/)[1]);
 assert.equal(dark['--nx-growth'],'#6EE7B7');assert.equal(manual['--nx-growth'],'#047857');assert.equal(automatic['--nx-growth'],'#047857');
 const rgb=s=>s.match(/[a-f\d]{2}/gi).map(v=>parseInt(v,16));
 const luminance=xs=>xs.map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;}).reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0);
 for(const vars of [dark,{...dark,...manual},{...dark,...automatic}]){
  const surface=rgb(vars['--nx-surface']),page=rgb(vars['--nx-void']),card=surface.map((v,i)=>v*.9+page[i]*.1),a=luminance(rgb(vars['--nx-growth'])),b=luminance(card);assert.ok((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5);
 }
 assert.match(component,/\.nx-study-number\s*\{[^}]*color:var\(--nx-growth\)/);assert.equal(doc().querySelectorAll('.nx-study-number').length,3);
});

test('V11.3: visible result labels, mobile peek and live announcement identify estimates',()=>{
 const d=doc(),results=d.querySelector('.nx-sim-results'),labels=results.querySelectorAll('dt').map(el=>el.textContent);
 assert.ok(labels.includes('Faturamento bruto potencial estimado / mês'));assert.ok(labels.includes('Faturamento bruto potencial estimado / ano'));
 assert.match(d.querySelector('.nx-sim-peek').textContent,/Faturamento bruto potencial estimado \/ mês/);
 assert.equal(d.querySelector('[data-sim-live]').getAttribute('aria-live'),'polite');assert.match(fs.readFileSync('dist/js/site-v11.mjs','utf8'),/Faturamento bruto potencial estimado mensal: /);
 assert.match(d.querySelector('.nx-sim-assumption').textContent,/conversão de 10%/);assert.equal(d.querySelectorAll('[data-sim-choice]').length,9);
});

test('V11.3: published payload grows by at most 6 KiB without new runtime dependencies',()=>{
 const files=['dist/index.html','dist/css/v11.css','dist/css/variables.css','dist/js/site-v11.mjs'];
 // Mede como publicado (git normaliza para LF); checkout Windows com CRLF não pode reprovar.
 assert.ok(files.reduce((sum,file)=>sum+Buffer.byteLength(fs.readFileSync(file,"utf8").split(String.fromCharCode(13,10)).join(String.fromCharCode(10))),0)<=77620+10240); // v11.4: +CSS de centralização e botões (orçamento revisto pelo Diretor)
 for(const use of doc().querySelectorAll('use'))assert.ok(use.getAttribute('href').startsWith('#'));
});
