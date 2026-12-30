// Synthetic API on loopback only; the real application/router is rendered.
const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const FRONT='http://127.0.0.1:5190';
const OUT='/private/tmp/cardio-03-a-evidence';
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 page.setDefaultTimeout(8000); page.on('dialog',d=>d.accept());
 let plans=[],role='PROFISSIONAL',modules=[{id:1,nome:'Neuro'},{id:2,nome:'Cardio'}],denied=0,historical=false,hold=false,release;
 const calls=[],external=[],errors=[];let passed=0;
 const plan=()=>({id:100,paciente_id:40,modulo_id:2,status:'ATIVO',data_inicio:'2026-12-20',data_fim:null,objetivo_geral:'Plano demonstrativo Cardio',observacoes:'Observações exclusivamente sintéticas.',objetivos:[{id:200,pts_id:100,descricao:'Objetivo demonstrativo existente',prioridade:'MEDIA',status:'ATIVO'}]});
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>localStorage.setItem('access_token','synthetic-only'));
 await page.route('**/*',async route=>{
  const r=route.request(),u=new URL(r.url());
  if(u.origin!==FRONT){external.push(u.origin);return route.abort();}
  if(!u.pathname.startsWith('/__synthetic-api'))return route.continue();
  const path=u.pathname.replace('/__synthetic-api',''),method=r.method();
  calls.push({path,query:u.search,method,body:r.postDataJSON()});
  const json=(data,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
  if(path==='/me')return json({id:50,nome:'Profissional sintético',perfil:role,clinica_id:1,profissional_id:70,modulos:modules});
  if(path==='/pts/paciente/40'){if(hold)await new Promise(r=>release=r);return json(denied?{detail:'synthetic denial'}:plans,denied||200);}
  if(path==='/pacientes/40')return historical?json({},403):json({id:40,nome:'Paciente demonstrativo Cardio'});
  if(path==='/atividades-terapeuticas/')return json([]);
  if(path==='/pts'&&method==='POST'){plans=[{...plan(),...r.postDataJSON(),objetivos:[]}];return json(plans[0],201);}
  if(path==='/pts/100/objetivos'&&method==='POST'){const obj={id:200,pts_id:100,...r.postDataJSON()};plans[0].objetivos.push(obj);return json(obj,201);}
  if(path==='/pts/100/encerrar'){plans[0].status='ENCERRADO';return json(plans[0]);}
  if(path==='/pts/100/reabrir'){plans[0].status='ATIVO';return json(plans[0]);}
  if(path==='/agenda-cuidados/objetivo/200')return json([]);
  if(path==='/cardiometabolico/pacientes/40')return json({id:40,nome:'Paciente demonstrativo Cardio',risco:'baixo',score_clinico:0,tendencia:'estavel',continuidade:{classification:'REGULAR'}});
  if(['/cardiometabolico/pacientes/40/evolucao','/cardiometabolico/pacientes/40/timeline','/diagnosticos/paciente/40'].includes(path))return json([]);
  errors.push('Unexpected API '+method+' '+path);return json({},500);
 });
 const load=async(neuro=false)=>{await page.goto(FRONT+(neuro?'/pacientes/40/pts?care_line=1':'/cardiometabolico/pacientes/40/pts?care_line=2'));await page.getByRole('heading',{name:'Plano Terapêutico Singular',exact:true}).waitFor();};
 const check=async(name,fn)=>{if(process.env.PTS_VISUAL_ONLY && !name.startsWith('T12'))return;await fn();passed++;console.log('PASS '+name);};
 try{
  if(process.env.PTS_VISUAL_ONLY){plans=[plan()];await load();}
  await check('T01 header placement, entry and T02 line identity',async()=>{
   await page.goto(FRONT+'/cardiometabolico/pacientes/40?care_line=2');await page.getByRole('button',{name:'PTS',exact:true}).waitFor();
   const labels=await page.getByRole('button').allTextContents();assert.ok(labels.indexOf('PTS')>labels.indexOf('+ Diagnóstico'));assert.ok(labels.indexOf('PTS')<labels.indexOf('+ Nova intervenção'));
   await page.getByRole('button',{name:'PTS',exact:true}).click();await page.getByText('Nenhum PTS ativo cadastrado.').waitFor();
   assert.match(page.url(),/cardiometabolico\/pacientes\/40\/pts\?care_line=2/);
   assert.ok(calls.some(c=>c.path==='/pts/paciente/40'&&c.query==='?modulo_id=2'));
   assert.ok(calls.some(c=>c.path==='/pacientes/40'&&c.query==='?care_line=2'));
  });
  await check('T03 empty state and T05 existing create/objective/close/reopen operations',async()=>{
   await page.getByRole('button',{name:'+ Criar PTS',exact:true}).click();await page.getByLabel('Objetivo Geral',{exact:true}).fill('Plano demonstrativo Cardio');await page.getByRole('button',{name:'Salvar PTS',exact:true}).click();
   await page.getByRole('button',{name:'+ Novo Objetivo',exact:true}).click();await page.getByLabel('Descrição',{exact:true}).fill('Objetivo demonstrativo existente');await page.getByRole('button',{name:'Salvar Objetivo',exact:true}).click();await page.getByText('Objetivo demonstrativo existente',{exact:true}).waitFor();
   assert.equal(calls.find(c=>c.path==='/pts'&&c.method==='POST').body.modulo_id,2);
   assert.equal(calls.find(c=>c.path==='/pts'&&c.method==='POST').body.paciente_id,40);
   await page.getByRole('button',{name:'Encerrar PTS',exact:true}).click();await page.getByRole('button',{name:'Reabrir PTS',exact:true}).click();await page.getByRole('button',{name:'Encerrar PTS',exact:true}).waitFor();
  });
  await check('T04 existing content and T10 contextual return',async()=>{
   plans=[plan()];await load();await page.getByText('Objetivo demonstrativo existente',{exact:true}).waitFor();await page.getByText('Observações exclusivamente sintéticas.',{exact:true}).waitFor();
   await page.getByRole('button',{name:'← Voltar',exact:true}).click();await page.getByRole('button',{name:'PTS',exact:true}).waitFor();assert.equal(new URL(page.url()).pathname,'/cardiometabolico/pacientes/40');assert.equal(new URL(page.url()).search,'?care_line=2');
  });
  await check('T06 denied line hides PTS entry',async()=>{
   modules=[{id:1,nome:'Neuro'}];await page.reload();await page.getByRole('heading',{name:'Prontuário 360° Cardiometabólico',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'PTS',exact:true}).count(),0);modules=[{id:1,nome:'Neuro'},{id:2,nome:'Cardio'}];
  });
  await check('T07/T09 denied direct access and communication errors never become empty/create',async()=>{
   for(const status of [401,403,404,500]){denied=status;await page.goto(FRONT+'/cardiometabolico/pacientes/40/pts?care_line=2');await page.getByRole('alert').waitFor();assert.equal(await page.getByText('Plano demonstrativo Cardio',{exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:'+ Criar PTS',exact:true}).count(),0);}
   denied=0;
  });
  await check('T08 mismatched patient or line response is rejected',async()=>{
   for(const override of [{paciente_id:41},{modulo_id:1}]){plans=[{...plan(),...override}];await page.goto(FRONT+'/cardiometabolico/pacientes/40/pts?care_line=2');await page.getByRole('alert').waitFor();assert.equal(await page.getByText('Plano demonstrativo Cardio',{exact:true}).count(),0);}plans=[plan()];
  });
  await check('Inactive link historical read/close only, no continuation or reopen',async()=>{
   historical=true;await load();await page.getByText(/Leitura histórica autorizada/).waitFor();assert.equal(await page.getByRole('button',{name:'+ Novo Objetivo',exact:true}).count(),0);
   await page.getByRole('button',{name:'Ver planejamento',exact:true}).click();await page.getByText('Nenhuma atividade planejada para este objetivo.').waitFor();assert.equal(await page.locator('form').count(),0);
   await page.getByRole('button',{name:'Encerrar PTS',exact:true}).click();await page.getByText('Nenhum PTS ativo cadastrado.').waitFor();assert.equal(await page.getByRole('button',{name:'Reabrir PTS',exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:'+ Criar PTS',exact:true}).count(),0);historical=false;
  });
  await check('SUPORTE read-only affordances',async()=>{role='SUPORTE';plans=[plan()];await load();assert.equal(await page.getByRole('button',{name:'Encerrar PTS',exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:'+ Novo Objetivo',exact:true}).count(),0);role='PROFISSIONAL';});
  await check('T11 Neuro shared route retains explicit line and unmodified layout scope',async()=>{plans=[{...plan(),modulo_id:1}];await load(true);await page.getByText('Módulo Neurodesenvolvimento',{exact:true}).waitFor();assert.equal(await page.locator('.cardio-pts').count(),0);assert.ok(calls.some(c=>c.path==='/pts/paciente/40'&&c.query==='?modulo_id=1'));});
  await check('Loading state hides stale plan/actions',async()=>{plans=[plan()];hold=true;await page.goto(FRONT+'/cardiometabolico/pacientes/40/pts?care_line=2');await page.getByText('Carregando PTS...',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Encerrar PTS',exact:true}).count(),0);hold=false;release();await page.getByRole('button',{name:'Encerrar PTS',exact:true}).waitFor();});
  await check('T12 responsive integrated route 1440/768/390, two final captures',async()=>{
   for(const width of [1440,768,390]){await page.setViewportSize({width,height:width===390?1800:1000});await page.evaluate(()=>document.fonts.ready);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`overflow ${width}`);if(width!==768)await page.screenshot({path:OUT+`/pts-${width}.png`,fullPage:false});}
  });
  assert.deepEqual(external,[]);assert.deepEqual(errors,[]);console.log(`TOTAL ${passed} PASS; zero external requests; synthetic API only`);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
