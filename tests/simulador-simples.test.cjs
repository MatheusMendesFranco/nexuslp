const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {environment}=require('./dom.cjs');
const doc=()=>environment(fs.readFileSync('dist/index.html','utf8')).document;
const choices={leads:[60,250,800],ticket:[300,2000,10000],neglect:[15,30,50]};

test('Simple simulator: three named native radio groups, exact choices, middle defaults and no typing',()=>{
 const d=doc(),fields=d.querySelectorAll('.nx-sim-controls fieldset');assert.equal(fields.length,3);
 const titles=['Quantos contatos novos sua empresa recebe por mês?','Qual o valor médio de uma venda?','Quantos desses contatos ficam sem resposta rápida ou sem retorno?'];
 fields.forEach((field,i)=>assert.equal(field.querySelector('legend').textContent,titles[i]));
 for(const [key,options] of Object.entries(choices)){
  const inputs=d.querySelectorAll(`[data-sim-choice="${key}"]`);assert.equal(inputs.length,3);
  assert.deepEqual(inputs.map(el=>Number(el.getAttribute('value'))),options);
  inputs.forEach((el,i)=>{assert.equal(el.getAttribute('type'),'radio');assert.equal(el.getAttribute('name'),'sim-choice-'+key);assert.equal(el.hasAttribute('checked'),i===1);assert.ok(el.parentElement.querySelector('span').textContent);});
 }
 assert.equal(d.querySelectorAll('[data-sim-range],[data-sim-number],.nx-sim-controls input[type="text"],.nx-sim-controls input[type="number"],.nx-sim-controls input[type="range"]').length,0);
 assert.match(d.querySelector('.nx-sim-assumption').textContent,/conversão de 10%/);
 const js=fs.readFileSync('dist/js/site-v11.mjs','utf8');assert.doesNotMatch(js,/parseNumber|data-sim-range|data-sim-number|data-sim-error|setCustomValidity/);
});

test('Simple simulator: every choice affects revenue and all 27 combinations pass the unchanged Worker validator',async()=>{
 const {initial,calculate}=await import('../dist/js/opportunities.mjs'),{validateLead,noteBody}=await import('../worker/index.js');
 assert.deepEqual(initial,{leads:250,neglect:30,conversion:10,ticket:2000});assert.equal(calculate(initial).monthly,15000);assert.equal(calculate(initial).annual,180000);
 for(const [key,options] of Object.entries(choices))assert.equal(new Set(options.map(value=>calculate({...initial,[key]:value}).monthly)).size,3);
 const now=Date.now();
 for(const leads of choices.leads)for(const ticket of choices.ticket)for(const neglect of choices.neglect){
  const simulation={leads,ticket,neglect,conversion:10,used:true};
  const lead=validateLead({submissionId:'11111111-1111-4111-8111-111111111111',name:'Pessoa Teste',email:'synthetic@example.org',phone:'21999999900',website:'',startedAt:now-3000,origin:'final',page:'/',simulation},now);
  assert.deepEqual(lead.simulation,{...calculate(simulation),used:true});assert.match(noteBody(lead,'https://nexusfluxo.com'),/conversão estimada: 10%/);
 }
});
