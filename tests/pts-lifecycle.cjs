// Real local application, synthetic API only; no external connection is allowed.
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const FRONT='http://127.0.0.1:5192', OUT='/private/tmp/cardio-03-fix-01-evidence';
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 page.setDefaultTimeout(8000);page.on('dialog',d=>d.accept());
 let status='ATIVO',line=2,role='PROFISSIONAL',passed=0;const errors=[],external=[];
 const plan=()=>({id:100,paciente_id:40,modulo_id:line,status,data_inicio:'2026-12-20',objetivo_geral:'Plano sintético',observacoes:'Histórico preservado',objetivos:[{id:200,descricao:'Objetivo sintético',prioridade:'MEDIA',status:'ATIVO'}]});
 page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(()=>localStorage.setItem('access_token','synthetic-only'));
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());if(url.origin!==FRONT){external.push(url.origin);return route.abort();}
  if(!url.pathname.startsWith('/__synthetic-api'))return route.continue();
  const path=url.pathname.replace('/__synthetic-api','');const json=(data,s=200)=>route.fulfill({status:s,contentType:'application/json',body:JSON.stringify(data)});
  if(path==='/me')return json({id:50,perfil:role,clinica_id:1,profissional_id:70,modulos:[{id:1,nome:'Neuro'},{id:2,nome:'Cardio'},{id:3,nome:'Saúde Mental'}]});
  if(path.endsWith('/encerrar')){status='ENCERRADO';return json(plan());}
  if(path.endsWith('/reabrir')){status='ATIVO';return json(plan());}
  if(path==='/pts/paciente/40')return json([plan()]);
  if(path==='/pacientes/40')return json({id:40,nome:'Pessoa sintética'});
  if(path==='/atividades-terapeuticas/')return json([]);
  if(path==='/atividades-terapeuticas/linhas')return json([{id:1,nome:'Neuro'},{id:2,nome:'Cardio'},{id:3,nome:'Saúde Mental'}]);
  if(path==='/agenda-cuidados/objetivo/200')return json([{id:500,pts_objetivo_id:200,atividade_nome:'Atividade sintética',frequencia_semanal:1,duracao_minutos:30,quantidade_sessoes:2,data_inicio:'2026-12-20',data_fim:'2026-12-30',status_execucao:'PLANEJADO'}]);
  if(path==='/saude-mental/pessoas/40/contextos/77')return json({nome_completo:'Pessoa sintética',instituicao_nome:'Instituição sintética',contexto_assistencial_id:77});
  if(path==='/saude-mental/pessoas/40/contextos/77/pts')return json({pode_registrar:true,itens:[plan()]});
  if(path.endsWith('/planejamentos'))return json([{id:500,atividade_nome:'Atividade sintética',quantidade_sessoes:2,status:'ATIVO'}]);
  if(path.endsWith('/cronograma'))return json({pode_registrar:status==='ATIVO',quantidade_materializada:2,quantidade_planejada:2,proposta:[],sessoes:[{id:900,numero_sessao:1,data_agendada:'2026-12-22',duracao_minutos:30,status:'AGENDADA'}]});
  if(path.includes('/gestao'))return json({},403);
  if(path.includes('/instituicoes'))return json([]);
  errors.push('Unexpected '+path);return json({},500);
 });
 const btn=name=>page.getByRole('button',{name,exact:true});
 const load=async()=>{await page.goto(FRONT+(line===2?'/cardiometabolico/pacientes/40/pts?care_line=2':'/pacientes/40/pts?care_line=1'));await btn('Encerrar PTS').waitFor();};
 const check=async(name,fn)=>{await fn();passed++;console.log('PASS '+name);};
 try{
  for(const module of [2,1])await check(`Lifecycle line ${module}: active, closed, reopened`,async()=>{
   line=module;status='ATIVO';await load();await btn('Planejar Atividade').click();await btn('Salvar Planejamento').waitFor();await btn('Registrar Frequência').waitFor();
   if(line===2)await page.screenshot({path:OUT+'/pts-active.png',fullPage:true});
   await btn('Encerrar PTS').click();await btn('Reabrir PTS').waitFor();await page.getByText('Histórico preservado',{exact:true}).waitFor();
   for(const name of ['+ Novo Objetivo','Salvar Planejamento','Registrar Frequência','Excluir Planejamento','📅 Sugerir Cronograma'])assert.equal(await btn(name).count(),0,name);
   await btn('Ver planejamento').waitFor();if(line===2)await page.screenshot({path:OUT+'/pts-closed.png',fullPage:true});
   await btn('Reabrir PTS').click();await btn('Encerrar PTS').waitFor();await btn('Planejar Atividade').waitFor();await btn('+ Novo Objetivo').click();
   const expected=line===2?'Ex.: Melhorar o acompanhamento longitudinal da pressão arterial.':'Ex.: Reduzir episódios de desregulação sensorial.';
   await page.getByPlaceholder(expected,{exact:true}).waitFor();if(line===2)await page.screenshot({path:OUT+'/pts-reopened.png',fullPage:true});
  });
  await check('General goal placeholders preserve Cardio and Neuro contracts',async()=>{
   // The real create editor is shown after closing the only plan.
   for(const module of [2,1]){line=module;status='ATIVO';await load();await btn('Encerrar PTS').click();await btn('+ Criar PTS').click();await page.getByPlaceholder(module===2?'Ex.: Melhorar o controle cardiometabólico e promover hábitos de vida saudáveis.':'Ex.: Melhorar interação social e comunicação funcional.',{exact:true}).waitFor();}
  });
  await check('Activity examples follow selected lines; multiple and empty are neutral',async()=>{
   role='ADMIN';await page.goto(FRONT+'/atividades-terapeuticas/nova?modulo=cardiometabolico');await page.getByPlaceholder('Ex.: Avaliação e acompanhamento da pressão arterial.',{exact:true}).waitFor();
   await page.getByRole('checkbox',{name:'Neuro',exact:true}).check();await page.getByPlaceholder('Ex.: Avaliação e acompanhamento longitudinal.',{exact:true}).waitFor();
   await page.getByRole('checkbox',{name:'Cardio',exact:true}).uncheck();await page.getByPlaceholder('Ex.: Integração Sensorial',{exact:true}).waitFor();
   await page.getByRole('checkbox',{name:'Neuro',exact:true}).uncheck();await page.getByPlaceholder('Ex.: Avaliação e acompanhamento longitudinal.',{exact:true}).waitFor();
   await page.getByRole('checkbox',{name:'Saúde Mental',exact:true}).check();await page.getByPlaceholder('Ex.: Acompanhamento do bem-estar emocional.',{exact:true}).waitFor();
  });
  await check('Mental contextual lifecycle and historical sessions',async()=>{
   role='PROFISSIONAL';line=3;status='ATIVO';await page.goto(FRONT+'/saude-mental/pessoas/40/contextos/77/pts?instituicao_id=4');await btn('Encerrar PTS').waitFor();await btn('Consultar Cronograma').waitFor();
   assert.equal(await btn('Planejar Atividade').isEnabled(),true);await btn('Encerrar PTS').click();await btn('Reabrir PTS').waitFor();
   for(const name of ['Editar PTS','Acompanhar Objetivo','Planejar Atividade','Editar planejamento','+ Novo planejamento'])assert.equal(await btn(name).isDisabled(),true,name);
   assert.equal(await btn('Consultar Cronograma').isEnabled(),true);await btn('Consultar Cronograma').click();await page.getByRole('link',{name:'Visualizar Sessão 1',exact:true}).waitFor();await btn('Fechar').click();
   await btn('Reabrir PTS').click();await btn('Encerrar PTS').waitFor();assert.equal(await btn('Editar PTS').isEnabled(),true);assert.equal(await btn('Planejar Atividade').isEnabled(),true);
  });
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log(`TOTAL ${passed} PASS, 0 FAIL; zero external requests`);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
