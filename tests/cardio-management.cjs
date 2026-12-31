// Synthetic browser contracts only. Every non-loopback request is blocked.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const FRONT = process.env.COCKPIT_FRONT_URL || 'http://127.0.0.1:5188';
const OUT = process.env.COCKPIT_ARTIFACTS || '/private/tmp/cardio-02-a-evidence';
const base = {
 indicadores:{total_pacientes:48,critico:2,alto_risco:6,moderado:10,baixo:22,indisponivel:8},
 continuidade:{REGULAR:28,ATENCAO:10,CRITICA:4,NAO_INICIADA:6},
 evolution:{com_registro:42,sem_registro:6}, pagination:{offset:0,limit:20,total:23},
 pacientes_criticos:[
  {id:101,nome:'Pessoa demonstrativa A',risco:'critico',continuidade:{classification:'REGULAR'},motivo_principal:'RISCO_CLINICO_CRITICO',sinais:['RISCO_CLINICO_CRITICO'],resumo:'Leitura sintética para revisão visual.',ultima_atualizacao:'2026-12-20'},
  {id:102,nome:'Pessoa demonstrativa B',risco:'baixo',continuidade:{classification:'CRITICA'},motivo_principal:'CONTINUIDADE_CRITICA',sinais:['CONTINUIDADE_CRITICA'],resumo:null,ultima_atualizacao:'2026-12-01'},
  {id:103,nome:'Pessoa demonstrativa C',risco:null,continuidade:{classification:'ATENCAO'},motivo_principal:'CONTINUIDADE_ATENCAO',sinais:['CONTINUIDADE_ATENCAO'],resumo:null,ultima_atualizacao:null}],
 recent_activity:[{id:'LONGITUDINAL_RECORD:1',tipo:'Registro Diário',nome:'Pessoa demonstrativa A',data:'2026-12-20',created_at:'2026-12-21T12:00:00Z',origem:'PROFISSIONAL',actor:{namespace:'usuarios',id:900,name:'Profissional demonstrativo'},metadata:{observacoes:'Observação exclusivamente sintética.',answers:[{field_id:1,name:'peso',values:{valor_numero:80}}]}},
 {id:'DIAGNOSIS:2',tipo:'Diagnóstico',nome:'Pessoa demonstrativa B',data:'2026-12-19',metadata:{cid:'Exemplo sintético'}},
 {id:'INTERVENTION:3',tipo:'Intervenção',nome:'Pessoa demonstrativa C',data:'2026-12-18',descricao:'Evento demonstrativo.'}],
 capabilities:{daily_record:'ACTIVE',interventions:'ACTIVE',timeline:'ACTIVE'}};
(async()=>{
 fs.mkdirSync(OUT,{recursive:true});
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 let data=structuredClone(base),role='ADMIN',failure=false,hold=false,release;
 const calls=[],errors=[];let passed=0;page.setDefaultTimeout(10000);
 page.on('console',m=>{if(m.type()==='error')console.error(m.text());});
 page.on('requestfailed',r=>console.error('FAILED',r.url(),r.failure()));
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
 await page.addInitScript(()=>localStorage.setItem('access_token','synthetic-only'));
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin!==FRONT) return route.abort();
  if(!u.pathname.startsWith('/__synthetic-api'))return route.continue();
  const path=u.pathname.replace('/__synthetic-api','');calls.push(path+u.search);
  const json=x=>route.fulfill({contentType:'application/json',body:JSON.stringify(x)});
  if(path==='/me')return json({id:900,nome:'Gestor demonstrativo',perfil:role,clinica_id:90,modulos:[{id:2,nome:'Cardiometabólico',slug:'cardiometabolico'}]});
  if(path==='/cardiometabolico/dashboard-analytics' || path==='/cockpit/profissional'){
   if(hold)await new Promise(resolve=>release=resolve);
   if(failure)return route.fulfill({status:500,body:'{}'});
   return json(path==='/cockpit/profissional'?{composition:data}:data);
  }
  return json([]);
 });
 // Real dashboard, auth context and care-line navigation; no global shell changes.
 const load=async()=>{await page.goto(FRONT+'/tests/fixtures/cardio-management.html');await page.getByRole('heading',{name:'Visão Executiva',exact:true}).waitFor();};
 const check=(name,fn)=>Promise.resolve().then(fn).then(()=>{passed++;console.log('PASS '+name)});
 try {
 await load();
 await check('executive indicators use full contract totals, not page length',async()=>assert.deepEqual(await page.locator('.stat-card__value').allTextContents(),['48','23','42','6']));
 await check('risk and continuity cards, values, tones and contrast',async()=>{
  assert.deepEqual(await page.locator('.cardio-management-distribution dd').allTextContents(),['2','6','10','22','8','28','10','4','6']);
  assert.deepEqual(await page.locator('.cardio-management-metric').evaluateAll(nodes=>nodes.map(e=>getComputedStyle(e).backgroundColor)),['rgb(254, 242, 242)','rgb(254, 242, 242)','rgb(255, 251, 235)','rgb(240, 253, 244)','rgb(243, 244, 246)','rgb(240, 253, 244)','rgb(255, 251, 235)','rgb(254, 242, 242)','rgb(243, 244, 246)']);
  const contrasts=await page.locator('.cardio-management-metric, .cardio-management-reason, .cardio-management-signals span').evaluateAll(nodes=>{
   const luminance=color=>color.match(/\d+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4;}).reduce((s,v,i)=>s+v*[0.2126,0.7152,0.0722][i],0);
   return nodes.map(e=>{const c=getComputedStyle(e),a=luminance(c.color),b=luminance(c.backgroundColor);return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);});
  });assert.ok(contrasts.every(c=>c>=4.5));
  assert.equal(await page.locator('.cardio-management-attention').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(255, 251, 235)');
 });
 await check('backend ordering, independent signals, no false trend',async()=>{
  assert.deepEqual(await page.locator('.cardio-priority h3').allTextContents(),base.pacientes_criticos.map(x=>x.nome));
  const text=await page.locator('.cardio-priority').nth(1).innerText();assert.match(text,/Risco clínico: Baixo/);assert.match(text,/Continuidade: Crítica/);
  assert.equal(await page.locator('.cardio-priority').nth(1).locator('.cardio-management-signals .cardio-management-tone--success').count(),1);
  assert.equal(await page.locator('.cardio-priority').nth(1).locator('.cardio-management-signals .cardio-management-tone--danger').count(),1);
  assert.equal(await page.locator('.cardio-management-reason.cardio-management-tone--danger').count(),2);
  assert.match(await page.locator('.cardio-priority').nth(2).innerText(),/Sem leitura/);
  assert.equal(await page.getByText('Tendência: indisponível',{exact:true}).count(),0);
 });
 await check('activity dates, authorship, observations and expansion preserved',async()=>{
  assert.equal(await page.locator('.cardio-timeline-card').count(),3);
  assert.match(await page.locator('.cardio-timeline-card').first().innerText(),/Data clínica: 20\/12\/2026/);
  assert.match(await page.locator('.cardio-timeline-card').first().innerText(),/Registrado em: 21\/12\/2026/);
  await page.getByText('Detalhes do registro',{exact:true}).click();assert.match(await page.locator('details').innerText(),/peso: 80/);
 });
 for(const width of [1440,768,390]){
  await page.setViewportSize({width,height:1000});
  await check('responsive '+width,async()=>{
   assert.equal(await page.locator('.cardio-management').evaluate(e=>e.scrollWidth<=e.clientWidth),true);
   await page.getByRole('button',{name:'Abrir prontuário'}).first().focus();
   assert.equal(await page.getByRole('button',{name:'Abrir prontuário'}).first().evaluate(e=>e===document.activeElement),true);

  });
 }
 await check('patient navigation preserves existing route',async()=>{await page.getByRole('button',{name:'Abrir prontuário'}).first().click();await page.waitForFunction(()=>document.querySelector('#destination').textContent==='/cardiometabolico/pacientes/101');assert.equal(await page.locator('#destination').textContent(),'/cardiometabolico/pacientes/101');});
 await check('quick actions retain destinations',async()=>{
  for(const [label,path] of [['Pacientes Cardio','/cardiometabolico/pacientes'],['Novo paciente','/pacientes/novo?modulo=cardiometabolico'],['Registro Diário','/cardiometabolico/pacientes'],['Intervenções','/cardiometabolico/pacientes']]){
   await page.getByRole('button',{name:label,exact:true}).click();await page.waitForFunction(expected=>document.querySelector('#destination').textContent===expected,path);assert.equal(await page.locator('#destination').textContent(),path);
  }
 });
 await check('pagination and endpoint preserved',async()=>{
  await page.getByRole('button',{name:'Próxima',exact:true}).click();await page.getByRole('heading',{name:'Visão Executiva',exact:true}).waitFor();
  assert.match(calls.at(-1),/dashboard-analytics\?offset=20&limit=20/);assert.equal(await page.getByRole('button',{name:'Próxima',exact:true}).isDisabled(),true);
  await page.getByRole('button',{name:'Anterior',exact:true}).click();await page.getByRole('heading',{name:'Visão Executiva',exact:true}).waitFor();assert.match(calls.at(-1),/offset=0&limit=20/);
 });
 await check('page failure hides stale data and supports return',async()=>{
  failure=true;await page.getByRole('button',{name:'Próxima',exact:true}).click();await page.getByRole('alert').waitFor();assert.equal(await page.locator('.stat-card').count(),0);
  failure=false;await page.getByRole('button',{name:'Voltar à primeira página'}).click();await page.getByRole('heading',{name:'Visão Executiva',exact:true}).waitFor();
 });
 await check('null and absent counters are not zero',async()=>{
  data={...structuredClone(base),indicadores:{total_pacientes:null},evolution:{},continuidade:{},pagination:{total:null},pacientes_criticos:[]};await load();
  assert.deepEqual(await page.locator('.stat-card__value').allTextContents(),Array(4).fill('Indisponível'));assert.equal(await page.getByRole('button',{name:'Próxima',exact:true}).isDisabled(),true);
 });
 await check('capabilities and singular preserved',async()=>{
  data={...structuredClone(base),pagination:{total:1},capabilities:{}};await load();assert.match(await page.locator('.cardio-pagination').innerText(),/1 pessoa prioritária/);
  assert.equal(await page.getByRole('button',{name:'Intervenções',exact:true}).count(),0);assert.equal(await page.getByRole('heading',{name:'Atividade Recente',exact:true}).count(),0);
 });
 await check('zero population and empty activity',async()=>{
  data={...structuredClone(base),indicadores:Object.fromEntries(Object.keys(base.indicadores).map(k=>[k,0])),evolution:{com_registro:0,sem_registro:0},continuidade:{REGULAR:0,ATENCAO:0,CRITICA:0,NAO_INICIADA:0},pagination:{total:0},pacientes_criticos:[],recent_activity:[]};await load();
  assert.deepEqual(await page.locator('.stat-card__value').allTextContents(),['0','0','0','0']);await page.getByText('Nenhuma pessoa ativa no escopo autorizado.').waitFor();await page.getByText('Nenhum evento encontrado.').waitFor();
 });
 await check('loading has no fabricated counters',async()=>{
  hold=true;await page.goto(FRONT+'/tests/fixtures/cardio-management.html');await page.getByText('Carregando Cockpit...').waitFor();assert.equal(await page.locator('.stat-card').count(),0);hold=false;release();await page.getByRole('heading',{name:'Visão Executiva',exact:true}).waitFor();
 });
 await check('professional flow and UI remain independent',async()=>{
  const before=calls.length;
  role='PROFISSIONAL';data=structuredClone(base);await page.goto(FRONT+'/tests/fixtures/cardio-management.html');
  await page.getByText('Panorama da população',{exact:true}).waitFor();
  await page.getByText('Nenhuma sessão na Agenda Assistencial.',{exact:true}).waitFor();
  assert.equal(await page.locator('.cardio-management').count(),0);
  assert.deepEqual(calls.slice(before).sort(),['/cockpit/profissional?care_line=2&offset=0&limit=20','/me','/sessoes-assistenciais/minhas?care_line=CARDIO']);
  for(const path of ['src/pages/cardiometabolico/CardioManagementCockpit.jsx','src/pages/cardiometabolico/CardioProfessionalCockpit.css','src/pages/cardiometabolico/TimelineCardiometabolico.jsx','src/hooks/useCareLineNavigate.js'])assert.equal(fs.readFileSync(path,'utf8'),execFileSync('git',['show',`HEAD:${path}`],{encoding:'utf8'}));
 });
 await check('integrated application route and shell',async()=>{
  role='ADMIN';data=structuredClone(base);
  for(const width of [1440,768,390]){
   await page.setViewportSize({width,height:1000});await page.goto(FRONT+'/cardiometabolico');
   await page.getByRole('heading',{name:'Visão Executiva',exact:true}).waitFor();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   if(width===390)assert.ok((await page.locator('.cardio-management').boundingBox()).width>=350);
   if(width!==768)await page.screenshot({path:`${OUT}/refined-${width}.png`,fullPage:true});

  }
 });
 assert.deepEqual(errors,[]);
 assert.equal(calls.filter(c=>c==='/sessoes-assistenciais/minhas?care_line=CARDIO').length,1);
 assert.ok(calls.every(c=>c==='/me'||c==='/sessoes-assistenciais/minhas?care_line=CARDIO'||c.startsWith('/cardiometabolico/dashboard-analytics?')||c.startsWith('/cockpit/profissional?')));
 console.log(`TOTAL ${passed} PASS; 0 FAIL; synthetic data only`);
 }catch(e){console.log({calls,errors,body:await page.locator('body').innerText()});throw e;}finally{if(release)release();await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
