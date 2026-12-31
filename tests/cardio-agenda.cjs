// Integrated routes, synthetic responses only. Run against a local build with VITE_API_URL=http://127.0.0.1:5199.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const front = 'http://127.0.0.1:5198';
const api = 'http://127.0.0.1:5199';
const out = process.env.COCKPIT_ARTIFACTS;
const isolation = process.argv.includes('--fix-02');
const review = process.argv.includes('--fix-01');
const today = '2026-12-30', tomorrow = '2026-12-31';
const dashboard = '/dashboard?care_line=2', agenda = '/agenda-assistencial?care_line=2';
const personal = '/sessoes-assistenciais/minhas';
const row = (id, paciente, status, day, hour) => ({
  id, paciente, paciente_id: 100 + id, numero_sessao: id, status, data_agendada: day,
  hora_inicio: hour, atividade: 'Acompanhamento cardiometabólico', duracao_minutos: 30,
});
const session = {...row(35,'Pessoa demonstrativa E','AGENDADA',tomorrow,'08:00:00'),
  numero_sessao:5, agenda_cuidado_id:80, profissional_id:70, hora_fim:'08:30:00'};
const rows = [
  row(1,'Pessoa demonstrativa A','REALIZADA',today,'08:00:00'),
  row(2,'Pessoa demonstrativa B','EM_ANDAMENTO',today,'09:30:00'),
  row(3,'Pessoa demonstrativa C','AGENDADA',today,null),
  row(4,'Pessoa demonstrativa D','CONFIRMADA',tomorrow,'10:00:00'),
  row(5,'Pessoa demonstrativa E','AGENDADA',tomorrow,'08:00:00'),
  row(6,'Pessoa demonstrativa F','AGENDADA','2027-01-02',null),
  row(7,'Pessoa demonstrativa G','AGENDADA','2027-01-03','10:00:00'),
  ...['CANCELADA','REALIZADA','REAGENDADA','DESCONHECIDA'].map((s,i)=>row(8+i,'Excluir',s,tomorrow,null)),
  row(12,'Excluir','REALIZADA','2026-12-29',null), row(13,'Excluir','REAGENDADA',today,null),
  row(14,'Excluir','CANCELADA',today,null),
];
const samePatient = {...session, id:91, numero_sessao:2, atividade:'Acompanhamento Neuro'};
const mental = {...row(90,'Somente Mental','AGENDADA','2099-01-01',null),contexto:{id:1},pode_registrar:false};
const neuro = row(91,'Somente Neuro','AGENDADA','2099-01-01',null);
const data = {
  indicadores:{total_pacientes:36,critico:1,alto_risco:6,moderado:10,baixo:16,indisponivel:3},
  continuidade:{REGULAR:15,ATENCAO:10,CRITICA:6,NAO_INICIADA:5},
  evolution:{com_registro:31,sem_registro:5},pagination:{offset:0,limit:20,total:21},
  pacientes_criticos:[{id:101,nome:'Pessoa demonstrativa A',risco:'critico',continuidade:{classification:'REGULAR'},
    motivo_principal:'RISCO_CLINICO_CRITICO',sinais:['RISCO_CLINICO_CRITICO'],ultima_atualizacao:today}],
  recent_activity:[],capabilities:{timeline:'ACTIVE'},
};

(async()=>{
  const browser = await chromium.launch({channel:'chrome',headless:true});
  try {
    const page = await browser.newPage({timezoneId:'UTC',viewport:{width:1440,height:1040}});
    page.setDefaultTimeout(10000);
    await page.clock.setFixedTime(new Date('2026-12-31T02:00:00Z'));
    await page.addInitScript(()=>localStorage.setItem('access_token','synthetic-only'));
    let mode='ready', role='PROFISSIONAL', modules=[1,2], passed=0;
    const calls=[], errors=[], held=[];
    let notifyHeld;
    const pass = label=>console.log('PASS',++passed,label);
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*', async route=>{
      const req=route.request(), u=new URL(req.url());
      if (u.origin===front) return route.continue();
      if (u.origin!==api || req.method()!=='GET') { errors.push(req.method()+' '+u.pathname); return route.abort(); }
      calls.push(u.pathname+u.search);
      const send=(json,status=200)=>route.fulfill({status,json});
      if (u.pathname==='/me') return send({id:99,perfil:role,nome:'Alex Demonstrativo',
        modulos:modules.map(id=>({id,nome:id===1?'Neurodesenvolvimento':'Cardiometabólico'}))});
      if (u.pathname==='/cockpit/profissional') return u.searchParams.get('care_line')==='1'
        ? send({total_pacientes:1,pacientes_prioritarios:[],atividades_recentes:[]})
        : send({composition:data},mode==='populationError'?500:200);
      if (u.pathname==='/cardiometabolico/dashboard-analytics') return send(data);
      if (u.pathname===personal) {
        if (isolation) {
          if (!u.search) return send([mental,samePatient,session]);
          if (u.search==='?care_line=NEURO') {
            if (mode==='holdNeuro') await new Promise(resolve=>{held.push(resolve);notifyHeld()});
            return send(mode==='emptyNeuro'?[]:[samePatient]);
          }
          if (u.search==='?care_line=CARDIO') return send([{...session,duracao_minutos:mode==='missing'?null:30}]);
          return send({},400);
        }
        if (review && mode==='neuro' && u.search==='?care_line=NEURO') return send([samePatient]);
        if (!u.search) return send([mental,neuro]);
        if (u.search==='?care_line=NEURO') return send([neuro]);
        if (u.search!=='?care_line=CARDIO') return send({},400);
        if (review) return send([session]);
        if (mode==='hold') await new Promise(resolve=>held.push(resolve));
        if (mode==='error') return send({},403);
        return send(mode==='empty'?[]:mode==='mixed'?[mental,...rows]:mode==='wrongLine'?[{...neuro,modulo_id:1}]:rows);
      }
      if (u.pathname.startsWith('/sessoes-assistenciais/')) {
        if ((review || isolation) && ['/sessoes-assistenciais/35','/sessoes-assistenciais/91'].includes(u.pathname)) {
          const selected=u.pathname.endsWith('/91') ? samePatient : session;
          const mentalDetail=mode==='mental';
          const person={id:mode==='wrongPatient'?999:session.paciente_id,nome:session.paciente};
          return send({
            sessao:{id:mode==='wrongId'?999:selected.id,numero:selected.numero_sessao,status:mode==='actual'?'REALIZADA':selected.status,
              data:session.data_agendada,hora_inicio:session.hora_inicio,hora_fim:session.hora_fim,
              duracao_minutos:mode==='actual'?18:null,duracao_segundos:mode==='actual'?1080:null},
            paciente:mentalDetail?null:person,pessoa:mentalDetail?person:null,
            contexto:mentalDetail?{id:6,instituicao:'Instituição sintética',instituicao_id:4,pts_id:70}:null,
            pode_registrar:mentalDetail?false:null,
            atividade:{id:12,nome:selected.atividade},
            profissional:{id:70,nome:'Alex Demonstrativo',ocupacao:'Profissional demonstrativo'},
            avaliacoes:[],intervencoes:[],
            resumo:{titulo:'Sessão nº 5',descricao:'Sessão nº 5 de acompanhamento para Pessoa demonstrativa E.',
              registro_realizado:false,avaliacoes_realizadas:0,intervencoes:0,
              sessoes_realizadas:1,total_sessoes:6,percentual_conclusao:16.7}
          });
        }
        const r=rows.find(item=>item.id===Number(u.pathname.split('/').pop()));
        if (!r) return send({},404);
        return send({sessao:{id:r.id,numero:r.numero_sessao,status:r.status,data:r.data_agendada,hora_inicio:r.hora_inicio},
          paciente:{id:r.paciente_id,nome:r.paciente},atividade:{nome:r.atividade},avaliacoes:[],intervencoes:[],
          contexto:mode==='wrongDetail'?{id:5}:null,
          resumo:{titulo:'Sessão agendada',descricao:'Consulta demonstrativa',registro_realizado:false,
            avaliacoes_realizadas:0,intervencoes:0,sessoes_realizadas:1,total_sessoes:6,percentual_conclusao:16.67}});
      }
      return send([]);
    });
    const go=path=>page.goto(front+path);
    const button=name=>page.getByRole('button',{name,exact:true});
    const schedule=page.locator('.cardio-agenda');
    const ready=()=>schedule.locator('li').first().waitFor();
    const url=path=>assert.equal(page.url(),front+path);
    const readonly=async()=>assert.equal(await page.getByRole('button',{name:/registrar atendimento|executar|finalizar|iniciar sessão|confirmar sessão/i}).count(),0);
    const capture=async (name,width)=>{
      await readonly();
      assert.ok(await page.evaluate(()=>[document.documentElement,document.querySelector('main')].every(el=>el.scrollWidth<=el.clientWidth)),name+' overflow '+width);
      if (out && review) {
        // Capture a single viewport to avoid repeated tiles in headless Chrome.
        const height=await page.evaluate(()=>document.documentElement.scrollHeight);
        await page.setViewportSize({width,height});
        await page.screenshot({path:out+'/'+name+'-'+width+'.png'});
      } else if(out) await page.screenshot({path:out+'/'+name+'-'+width+'.png',fullPage:true});
    };
    if (isolation) {
      const neuroAgenda='/agenda-assistencial?care_line=1';
      const sessionPath='/sessoes-assistenciais/35';
      const visible=text=>page.getByText(text,{exact:true}).first().waitFor();
      const absent=async text=>assert.equal(await page.getByText(text,{exact:true}).count(),0);
      for (const line of [1,2]) {
        modules=[line];
        await go(line===1?neuroAgenda:agenda);
        await visible(line===1?samePatient.atividade:session.paciente);
        assert.equal(calls.at(-1),personal+'?care_line='+(line===1?'NEURO':'CARDIO'));
        await go(line===1?agenda:neuroAgenda);
        await visible('Agenda indisponível para esta linha.');
        pass('single module '+line);
      }
      modules=[1,2];
      mode='emptyNeuro';
      await go(neuroAgenda);
      await visible('Nenhum próximo atendimento agendado.');
      await readonly();pass('empty Neuro without Cardio actions');
      mode='ready';
      await go('/dashboard?care_line=1');
      const selector=page.getByRole('combobox',{name:'Linha de Cuidado ativa'});
      await page.getByText(session.paciente,{exact:false}).first().waitFor();
      await selector.selectOption('2');await ready();await readonly();
      await selector.selectOption('1');await page.getByText(session.paciente,{exact:false}).first().waitFor();
      assert.equal(await schedule.count(),0);
      pass('Neuro Cardio Neuro');
      await go(neuroAgenda);await visible(samePatient.atividade);
      await page.reload();await visible(samePatient.atividade);
      assert.equal(await button('Registrar Atendimento').count(),1);
      await button('Registrar Atendimento').click();
      await visible('Objetivo desta sessão');
      url('/sessoes-assistenciais/91/executar?care_line=1');pass('Neuro reload and legitimate registration form');
      for (const path of [sessionPath+'?care_line=1',sessionPath+'/executar?care_line=1',
          sessionPath+'/executar?care_line=2',sessionPath+'/executar',
          '/sessoes-assistenciais/91?care_line=2',sessionPath+'?care_line=1&care_line=2']) {
        const start=calls.length;
        await go(path);
        await page.getByText(/indisponível para esta linha|indisponível na sua agenda/).first().waitFor();
        assert.ok(!calls.slice(start).some(c=>/^\/sessoes-assistenciais\/\d+/.test(c)));
        await readonly();pass('blocked '+path);
      }
      await go('/agenda-assistencial?espaco=saude-mental');
      await page.getByText(mental.paciente,{exact:false}).first().waitFor();
      assert.equal(await page.getByText(session.paciente,{exact:false}).count(),0);
      assert.ok(await button('Registrar Atendimento').isDisabled());pass('context only');
      await go('/agenda-assistencial');await visible(samePatient.atividade);
      assert.equal(await button('Registrar Atendimento').count(),2);
      assert.equal(await button('Visualizar Sessão').count(),3);pass('shared agenda Cardio read-only');
      const requested=new Promise(resolve=>{notifyHeld=resolve});
      mode='holdNeuro';
      await go(neuroAgenda);
      const switchLine=async line=>page.evaluate(value=>{
        window.history.pushState({},'', '/agenda-assistencial?care_line='+value);
        window.dispatchEvent(new PopStateEvent('popstate'));
      },line);
      await page.getByText(/Carregando Agenda Assistencial/).first().waitFor();
      await requested;assert.ok(held.length);
      await switchLine(2);await ready();
      mode='ready';held.splice(0).forEach(resolve=>resolve());
      await switchLine(1);await visible(samePatient.atividade);await absent(mental.paciente);
      assert.equal(await button('Visualizar Sessão').count(),1);pass('late response and scoped remount');
      for (const width of [1440,390]) {
        await page.setViewportSize({width,height:1000});
        if(out) await page.screenshot({path:out+'/agenda-neuro-'+width+'.png',fullPage:true});
        await switchLine(2);await ready();await readonly();
        if(out) await page.screenshot({path:out+'/agenda-cardio-'+width+'.png',fullPage:true});
        await go(sessionPath+'?care_line=2');await visible('Duração planejada');await visible('30 minutos');
        await readonly();
        if(out) await page.screenshot({path:out+'/sessao-cardio-'+width+'.png',fullPage:true});
        pass('planned duration and read-only '+width);
        await go(neuroAgenda);await visible(samePatient.atividade);
      }
      for (mode of ['missing','actual']) {
        await go(sessionPath+'?care_line=2');
        await visible(mode==='actual'?'18 minutos':'Não informada');
        await absent('30 minutos');pass('duration '+mode);
      }
      assert.deepEqual(errors,[]);pass('no browser errors or writes');
      return;
    }
    if (review) {
      for (const path of ['/cardiometabolico','/cardiometabolico?care_line=2']) {
        const start=calls.length;
        await go(path);await ready();url(dashboard);
        const selector=page.getByRole('combobox',{name:'Linha de Cuidado ativa'});
        assert.ok(await selector.isVisible());
        assert.equal(await selector.inputValue(),'2');
        assert.equal(await selector.locator('option').count(),3);
        assert.ok(calls.slice(start).includes(personal+'?care_line=CARDIO'));
        pass('professional '+path);
        modules=[1];
        const denied=calls.length;
        await go(path);await page.getByText(/Selecione uma Linha de Cuidado autorizada/).waitFor();
        url(dashboard);
        assert.deepEqual(calls.slice(denied),['/me']);
        pass('no Cardio entitlement '+path);
        modules=[1,2];role='ADMIN_CLINICA';
        const manager=calls.length;
        await go(path);await page.getByText('Visão Executiva',{exact:true}).waitFor();url(path);
        assert.equal(await schedule.count(),0);
        assert.ok(!calls.slice(manager).some(call=>call.startsWith(personal)||call.startsWith('/cockpit/profissional')));
        pass('management '+path);
        role='PROFISSIONAL';
      }
      const detail='/sessoes-assistenciais/35';
      for (const [context,query] of [['ready','?care_line=2'],['neuro','?care_line=1'],['mental','?espaco=saude-mental']]) {
        mode=context;
        await go((context==='neuro'?'/sessoes-assistenciais/91':detail)+query);
        await page.getByRole('heading',{name:context==='neuro'?'Sessão nº 2':'Sessão nº 5',level:1,exact:true}).waitFor();
        const cardio=context==='ready';
        const card=page.locator('section').filter({has:page.getByRole('heading',{
          name:cardio?'Execução do planejamento':'Evolução do Plano Terapêutico',exact:true})});
        assert.deepEqual(await card.locator('p').allTextContents(),cardio?['1 de 6 sessões realizadas']:['Sessão 1 de 6','1 sessões realizadas']);
        assert.deepEqual(await card.locator('span').allTextContents(),cardio?['Início','Total planejado']:['Início do plano','Conclusão']);
        assert.ok(await card.getByText('16,7%',{exact:true}).isVisible());
        assert.equal(await card.locator('div[style*="width: 16.7%"]').count(),1);
        pass('completed 1/6 and percentage '+context);
        if (cardio) for (const width of [1440,390]) {
          await page.setViewportSize({width,height:1000});
          await capture('sessao',width);
          pass('session '+width);
        }
      }
      for (mode of ['wrongId','wrongPatient']) {
        const start=calls.length;
        await go(detail+'?care_line=2');
        await page.locator('.cardio-session [role=alert]').waitFor();
        assert.deepEqual(calls.slice(start),['/me',personal+'?care_line=CARDIO',detail]);
        assert.doesNotMatch(await page.locator('body').innerText(),/Pessoa demonstrativa E|Execução do planejamento/);
        pass('rejected '+mode);
      }
      assert.deepEqual(errors,[]);
      return;
    }
    await go('/cardiometabolico');await page.locator('.cardio-v2 .cardio-agenda li').first().waitFor();url(dashboard);
    assert.equal(await page.locator('select').inputValue(),'2');
    await page.getByText(/Boa noite, Alex!/).waitFor();
    pass('direct entry and selector');
    await go('/cardiometabolico/pacientes');await button('Cockpit Assistencial').click();await page.locator('.cardio-v2 .cardio-agenda li').first().waitFor();url(dashboard);
    pass('menu without prior query');
    assert.deepEqual(await schedule.locator('dd').allTextContents(),['3','1','4']);
    assert.match(await schedule.innerText(),/30\/12\/2026/);
    assert.match(await schedule.innerText(),/Horário não definido/);
    assert.doesNotMatch(await schedule.innerText(),/Excluir|Somente/);
    assert.deepEqual(await schedule.locator('li strong').allTextContents(),['A','B','C','E','D','F'].map(x=>'Pessoa demonstrativa '+x));
    pass('Cuiaba date at UTC boundary, statuses, order and missing time');
    const count=()=>calls.filter(x=>x.startsWith(personal)).length;
    const before=count();
    await button('Próxima').click();await button('Anterior').waitFor();
    assert.equal(count(),before);assert.deepEqual(await schedule.locator('dd').allTextContents(),['3','1','4']);
    await button('Anterior').click();await button('Próxima').waitFor();
    pass('independent clinical pagination');
    for (const width of [1440,390]) {
      await page.setViewportSize({width,height:1000});
      await capture('cockpit',width);
      await schedule.locator('li').nth(3).getByRole('button').click();
      await page.getByText('Sessão nº 5',{exact:true}).waitFor();url('/sessoes-assistenciais/5?care_line=2');
      await capture('sessao',width);
      await button('← Voltar para Cockpit').click();await page.locator('.cardio-v2 .cardio-agenda li').first().waitFor();url(dashboard);
      await button('Agenda Assistencial →').click();await page.locator('.ca-full li').first().waitFor();url(agenda);
      assert.equal(await schedule.locator('li').count(),7);
      await capture('agenda',width);
      await schedule.locator('li').last().getByRole('button').click();
      await page.getByText('Sessão nº 7',{exact:true}).waitFor();
      await page.reload();await button('← Voltar para Agenda').click();await page.locator('.ca-full li').first().waitFor();url(agenda);
      await button('← Voltar para Cockpit').click();await page.locator('.cardio-v2 .cardio-agenda li').first().waitFor();url(dashboard);
      pass('read-only routes, reload and returns '+width);
    }
    await go('/sessoes-assistenciais/91?care_line=2');await page.locator('.cardio-session [role=alert]').waitFor();
    assert.ok(!calls.includes('/sessoes-assistenciais/91'));pass('unlisted detail refused before request');
    mode='wrongDetail';await go('/sessoes-assistenciais/5?care_line=2');await page.locator('.cardio-session [role=alert]').waitFor();
    await readonly();pass('contextual detail refused');
    for(mode of ['error','mixed','wrongLine','empty','hold']){
      await go(dashboard);await page.getByText('Panorama da população',{exact:true}).waitFor();
      if(mode==='empty')await schedule.getByText('Nenhuma sessão na Agenda Assistencial.').waitFor();
      else await schedule.getByRole(mode==='hold'?'status':'alert').waitFor();
      assert.equal(await schedule.locator('dd,li').count(),0);
      if(mode==='hold'){await page.waitForLoadState('load');assert.ok(held.length);held.forEach(resolve=>resolve());await ready();}
      pass('independent agenda '+mode);
    }
    mode='populationError';await go(dashboard);await ready();await page.locator('.cardio-v2-state[role=alert]').waitFor();
    pass('population error does not hide agenda');
    assert.ok(calls.filter(x=>x.startsWith(personal)).every(x=>x===personal+'?care_line=CARDIO'));
    modules=[1];mode='ready';const prior=count();await go(agenda);await page.getByRole('alert').waitFor();
    await go('/cardiometabolico');await page.getByText(/Selecione uma Linha de Cuidado autorizada/).waitFor();
    assert.equal(count(),prior);pass('no module access from URL alone');
    modules=[1,2];await go(dashboard);await ready();await page.locator('select').selectOption('1');
    await page.getByText('Somente Neuro',{exact:false}).first().waitFor();assert.equal(await schedule.count(),0);
    await page.locator('select').selectOption('2');await page.locator('.cardio-v2 .cardio-agenda li').first().waitFor();url(dashboard);pass('line changes');
    await go('/agenda-assistencial?espaco=saude-mental');
    await page.getByText(/Somente Mental/).first().waitFor();
    assert.ok(await button('Registrar Atendimento').first().isDisabled());assert.equal(calls.at(-1),personal);
    pass('mental context retains existing action and denial');
    role='ADMIN_CLINICA';const n=count();await go('/cardiometabolico');await page.getByText('Visão Executiva',{exact:true}).waitFor();
    assert.equal(count(),n);assert.equal(await schedule.count(),0);pass('management unchanged');
    assert.deepEqual(errors,[]); pass('no page errors or non-GET operations');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
