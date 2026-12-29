// Local synthetic contracts. All non-loopback traffic is aborted.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {execFileSync} = require('node:child_process');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const FRONT = 'http://127.0.0.1:5189';
const OUT = '/private/tmp/cardio-02-b-evidence/refinement';
const patient = {id:101,nome:'Pessoa demonstrativa Cardio',pressao:'128/82',glicemia:103,peso:78.45,imc:25.62,risco:'baixo',score_clinico:0,tendencia:'estavel',protocolo:'preventivo',leitura_clinica:'Leitura automatizada sintética preservada para homologação visual.',ultima_atualizacao:'2026-12-20',continuidade:{classification:'CRITICA'}};
const diagnoses = [{id:701,descricao_clinica:'Diagnóstico demonstrativo',status:'ATIVO',tipo:'CONFIRMADO',cid:'Z00',data_diagnostico:'2026-12-18',medico_nome:'Profissional sintético',medico_especialidade:'Especialidade demonstrativa',medico_crm:'DEMO',observacoes:'Observação sintética integral.\nSegunda linha preservada.'}];
const evolution = [
 {data:'2026-12-18',glicemia_jejum:108,pressao_sistolica:132,pressao_diastolica:86,peso:79.2,imc:25.87},
 {data:'2026-12-19',glicemia_jejum:null,pressao_sistolica:null,pressao_diastolica:null,peso:null,imc:null},
 {data:'2026-12-20',glicemia_jejum:105,pressao_sistolica:130,pressao_diastolica:84,peso:78.7,imc:25.71},
 {data:'2026-12-20',glicemia_jejum:103,pressao_sistolica:128,pressao_diastolica:82,peso:78.45,imc:25.62}];
const events = [
 {id:'LONGITUDINAL_RECORD:901',tipo:'Registro Diário',data:'2026-12-20',created_at:'2026-12-21T12:00:00Z',origem:'PROFISSIONAL',actor:{namespace:'usuarios',id:801,name:'Autor demonstrativo'},metadata:{observacoes:'Observação integral sintética.\nSem truncamento.',answers:[{field_id:1,name:'peso',values:{valor_numero:78.45}},{field_id:2,name:'detalhe',values:{valor_texto:'Conteúdo sintético completo'}}]}},
 {id:'DIAGNOSIS:701',tipo:'Diagnóstico',data:'2026-12-18',metadata:{cid:'Z00'},descricao:'Descrição do evento preservada.'},
 {id:'INTERVENTION:801',tipo:'Intervenção',data:null,created_at:null,descricao:'Evento sem autoria informada.'}];
(async()=>{
 fs.mkdirSync(OUT,{recursive:true});
 const browser = await chromium.launch({channel:'chrome',headless:true});
 const page = await browser.newPage({viewport:{width:1440,height:1000},timezoneId:'America/Cuiaba'});
 page.setDefaultTimeout(10000);
 let p=structuredClone(patient),d=structuredClone(diagnoses),e=structuredClone(evolution),t=structuredClone(events),fail='',hold=false,release;
 const calls=[],errors=[],external=[];let passed=0;
 page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>localStorage.setItem('access_token','synthetic-only'));
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin!==FRONT){external.push(u.origin);return route.abort();}
  if(!u.pathname.startsWith('/__synthetic-api'))return route.continue();
  const path=u.pathname.replace('/__synthetic-api','');calls.push({path,query:u.search,method:route.request().method()});
  const json=data=>route.fulfill({contentType:'application/json',body:JSON.stringify(data)});
  if(path==='/me')return json({id:801,nome:'Profissional demonstrativo',perfil:'PROFISSIONAL',clinica_id:90,profissional_id:801,modulos:[{id:2,nome:'Cardiometabólico',slug:'cardiometabolico'}]});
  if(path===fail)return route.fulfill({status:500,body:'{}'});
  if(path==='/cardiometabolico/pacientes/101'){if(hold)await new Promise(r=>release=r);return json(p);}
  if(path==='/diagnosticos/paciente/101'){assert.equal(u.searchParams.get('care_line'),'CARDIO');return json(d);}
  if(path==='/cardiometabolico/pacientes/101/evolucao')return json(e);
  if(path==='/cardiometabolico/pacientes/101/timeline')return json(t);
  if(path==='/pacientes/101/relatorio-pdf')return route.fulfill({contentType:'application/pdf',body:'%PDF-1.4\n% synthetic download fixture only'});
  throw new Error('Unexpected synthetic request: '+path);
 });
 const check=async(name,fn)=>{if(process.env.CARDIO_RECORD_CASE && !name.includes(process.env.CARDIO_RECORD_CASE))return;await fn();passed++;console.log('PASS '+name);};
 const load=async(integrated=false)=>{
  await page.goto(FRONT+(integrated?'/cardiometabolico/pacientes/101?care_line=2':'/tests/fixtures/cardio-record.html'));
  await page.getByRole('heading',{name:'Prontuário 360° Cardiometabólico',exact:true}).waitFor();
  await page.getByLabel('Tipo de evento').waitFor();
 };
 const reset=()=>{p=structuredClone(patient);d=structuredClone(diagnoses);e=structuredClone(evolution);t=structuredClone(events);fail='';};
 try {
  await load();
  await check('header, metrics, precision, units and clinical date',async()=>{
   assert.deepEqual(await page.locator('.stat-card__value').allTextContents(),['128/82','103','78.45','25.62']);
   assert.match(await page.locator('.cardio-record-metrics').innerText(),/mmHg/);assert.match(await page.locator('.cardio-record-metrics').innerText(),/mg\/dL/);
   assert.match(await page.locator('.cardio-record-metrics').innerText(),/kg\/m²/);await page.getByText('Data clínica da leitura: 20/12/2026. Valores disponíveis na leitura atual.').waitFor();
  });
  await check('independent risk/continuity and unchanged intelligence',async()=>{
   assert.match(await page.locator('.cardio-record-badges').innerText(),/Risco clínico: Baixo/);assert.match(await page.locator('.cardio-record-badges').innerText(),/Continuidade: Crítica/);
   assert.equal(await page.locator('.cardio-record-badges .cardio-record-tone--success').count(),1);assert.equal(await page.locator('.cardio-record-badges .cardio-record-tone--danger').count(),1);
   assert.deepEqual(await page.locator('.cardio-record-intelligence dd').allTextContents(),['Baixo','0','Estável','Preventivo']);
   assert.equal(await page.locator('.cardio-record-reading p').textContent(),patient.leitura_clinica);
   await page.getByText('A classificação legada de protocolo não representa um plano assistencial estruturado.').waitFor();
  });
  await check('diagnosis content, date, status and observations',async()=>{
   const text=await page.locator('.cardio-record-diagnoses').innerText();
   for(const value of ['Diagnóstico demonstrativo','ATIVO','CONFIRMADO','Z00','18/12/2026','Profissional sintético','Especialidade demonstrativa','DEMO','Observação sintética integral.\nSegunda linha preservada.'])assert.ok(text.includes(value));
  });
  await check('four charts, five original series and null gaps',async()=>{
   assert.equal(await page.locator('.recharts-wrapper').count(),4);
   await page.waitForFunction(()=>document.querySelectorAll('.recharts-line-dot').length===15);
   assert.deepEqual(await page.locator('.recharts-legend-item-text').allTextContents(),['Glicemia em jejum (mg/dL)','Diastólica (mmHg)','Sistólica (mmHg)','Peso (kg)','IMC (kg/m²)']);
   const paths=await page.locator('.recharts-line-curve').evaluateAll(nodes=>nodes.map(x=>x.getAttribute('d')));
   assert.equal(paths.length,5);assert.ok(paths.every(path=>(path.match(/M/g)||[]).length===2));
   // Three valid points per series including both same-day records; null record is not interpolated.
   assert.equal(await page.locator('.recharts-line-dot').count(),15);
  });
  await check('timeline ordering, clinical/entry dates, authorship, channel and details',async()=>{
   assert.deepEqual(await page.locator('.cardio-timeline-card h3').allTextContents(),events.map(x=>'●'+x.tipo));
   const first=await page.locator('.cardio-timeline-card').first().innerText();
   for(const value of ['20/12/2026','21/12/2026','08:00:00','Canal: PROFISSIONAL','Autoria: Autor demonstrativo','Observação integral sintética.\nSem truncamento.'])assert.ok(first.includes(value));
   await page.getByText('Detalhes do registro',{exact:true}).click();assert.match(await page.locator('details').innerText(),/peso: 78.45/);assert.match(await page.locator('details').innerText(),/Conteúdo sintético completo/);
   assert.doesNotMatch(await page.locator('.cardio-timeline-card').last().innerText(),/Autoria:/);
  });
  await check('record event types, channel markers and neutral fallback',async()=>{
   assert.deepEqual(await page.locator('.cardio-record-timeline .cardio-timeline-card').evaluateAll(nodes=>nodes.map(x=>getComputedStyle(x).backgroundColor)),['rgb(240, 253, 244)','rgb(255, 251, 235)','rgb(239, 246, 255)']);
   assert.equal(await page.locator('.cardio-record-channel').count(),1);
   assert.equal(await page.locator('.cardio-record-channel').textContent(),'Canal: PROFISSIONAL');
   assert.equal(await page.locator('.cardio-record-event-author').count(),1);
   assert.equal(await page.locator('.cardio-record-event-dates').count(),3);
   t=[{id:'UNKNOWN:1',tipo:'Tipo futuro',data:null,metadata:{observacoes:'Sem autoria inferida.'}}];await load();
   assert.equal(await page.locator('.cardio-record-event--neutral').evaluate(x=>getComputedStyle(x).backgroundColor),'rgb(248, 250, 252)');
   assert.equal(await page.locator('.cardio-record-channel,.cardio-record-event-author').count(),0);
   t=structuredClone(events);await load();
  });
  await check('local filter is scoped, preserves order and makes no requests',async()=>{
   const before=calls.length;await page.getByLabel('Tipo de evento').selectOption('Diagnóstico');
   assert.equal(await page.locator('.cardio-timeline-card').count(),1);await page.getByText('Filtro local dos eventos carregados (1 de 3). Não consulta outros períodos ou páginas do histórico.').waitFor();
   assert.equal(calls.length,before);await page.getByLabel('Tipo de evento').selectOption('');assert.equal(await page.locator('.cardio-timeline-card').count(),3);
  });
  await check('report period, CARDIO query and download preserved',async()=>{
   await page.getByRole('button',{name:'Gerar relatório',exact:true}).click();await page.getByLabel('Data inicial').fill('2026-12-18');await page.getByLabel('Data final').fill('2026-12-20');
   const download=page.waitForEvent('download');await page.getByRole('dialog').getByRole('button',{name:'Gerar relatório'}).click();assert.equal((await download).suggestedFilename(),'relatorio_cardio_101.pdf');
   const call=calls.find(x=>x.path==='/pacientes/101/relatorio-pdf');const q=new URLSearchParams(call.query);assert.equal(q.get('care_line'),'CARDIO');assert.equal(q.get('period_start'),'2026-12-18');assert.equal(q.get('period_end'),'2026-12-20');
  });
  await check('existing actions retain contextual routes',async()=>{
   for(const [label,destination] of [['← Voltar','/cardiometabolico/pacientes?care_line=2'],['+ Registro diário','/cardiometabolico/pacientes/101/registro-diario?care_line=2'],['+ Diagnóstico','/pacientes/101/diagnosticos/novo?care_line=CARDIO'],['+ Nova intervenção','/cardiometabolico/pacientes/101/intervencao?care_line=2'],['Ver diagnóstico','/diagnosticos/701?care_line=CARDIO']]){
    await load();await page.getByRole('button',{name:label,exact:true}).click();await page.waitForFunction(expected=>document.querySelector('#destination').textContent===expected,destination);
   }
  });
  await check('unavailable values and trend are not replaced by zero',async()=>{
   p={id:101,nome:patient.nome,pressao:null,glicemia:null,peso:null,imc:null,score_clinico:null,tendencia:'monitoramento inicial'};d=[];e=[];t=[];await load();
   assert.deepEqual(await page.locator('.stat-card__value').allTextContents(),Array(4).fill('Indisponível'));assert.deepEqual(await page.locator('.cardio-record-intelligence dd').allTextContents(),Array(4).fill('Indisponível'));
   assert.equal(await page.getByText('Indisponível — sem medições válidas para este indicador.',{exact:true}).count(),4);await page.getByText('Nenhum diagnóstico registrado.').waitFor();await page.getByText('Nenhum evento encontrado.').waitFor();
  });
  await check('loading hides patient content',async()=>{
   reset();hold=true;await page.goto(FRONT+'/tests/fixtures/cardio-record.html');await page.getByRole('status').waitFor();assert.equal(await page.locator('.stat-card').count(),0);hold=false;release();await page.getByLabel('Tipo de evento').waitFor();
  });
  await check('patient and child errors do not fabricate clinical content',async()=>{
   fail='/cardiometabolico/pacientes/101';await page.goto(FRONT+'/tests/fixtures/cardio-record.html');await page.getByRole('alert').waitFor();assert.equal(await page.locator('.stat-card').count(),0);
   fail='/cardiometabolico/pacientes/101/evolucao';await load();await page.getByText('Não foi possível carregar a evolução.').waitFor();assert.equal(await page.locator('.recharts-wrapper').count(),0);
   fail='/cardiometabolico/pacientes/101/timeline';await page.goto(FRONT+'/tests/fixtures/cardio-record.html');await page.getByText('Não foi possível carregar a Timeline.').waitFor();assert.equal(await page.locator('.cardio-timeline-card').count(),0);reset();
  });
  for(const width of [1440,768,390])await check('integrated route responsive '+width,async()=>{
   await page.setViewportSize({width,height:1000});await load(true);await page.waitForFunction(()=>document.querySelectorAll('.recharts-line-dot').length===15);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   const cols=await page.locator('.cardio-record-charts').evaluate(x=>getComputedStyle(x).gridTemplateColumns.split(' ').length);assert.equal(cols,width===1440?2:1);
   await page.getByLabel('Tipo de evento').focus();assert.equal(await page.getByLabel('Tipo de evento').evaluate(x=>x===document.activeElement),true);
   if(width!==768){
    // Recharts animates lines for 1500ms; capture the settled visual, not a transitional frame.
    await page.waitForTimeout(1800);
    await page.screenshot({path:`${OUT}/record-${width}.png`,fullPage:true});
   }
  });
  await check('shared controls, cockpit renderer and chart contracts preserved',async()=>{
   for(const file of ['src/components/ReportDownload.jsx','src/hooks/useCareLineNavigate.js','src/services/cardiometabolico.js','src/services/cardiometabolico/evolucao.js','src/services/cardiometabolico/timeline.js','src/services/diagnosticos.js','src/pages/cardiometabolico/CardioManagementCockpit.jsx','src/pages/cardiometabolico/CardioProfessionalCockpit.jsx'])assert.equal(fs.readFileSync(file,'utf8'),execFileSync('git',['show',`HEAD:${file}`],{encoding:'utf8'}));
   const file='src/pages/cardiometabolico/TimelineCardiometabolico.jsx';const prior=execFileSync('git',['show',`HEAD:${file}`],{encoding:'utf8'});const current=fs.readFileSync(file,'utf8');
   const renderer=s=>s.slice(s.indexOf('export function TimelineEvents'),s.indexOf('// Record-only presentation:') === -1 ? s.indexOf('export default function') : s.indexOf('// Record-only presentation:'));assert.equal(renderer(current),renderer(prior));
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.ok(calls.every(x=>x.method==='GET'));
  });
  console.log(`TOTAL ${passed} PASS; 0 FAIL; 0 SKIP; synthetic local responses only`);
 }finally{if(release)release();await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
