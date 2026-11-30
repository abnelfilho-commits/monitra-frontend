// Session adapter keeps clinical date independent from persistence/finalization.
(async()=>{
 const assert=require('node:assert/strict');
 const {sessionEvents}=await import('../src/pages/saudeMental/bemEstarPresentation.js');
 const [event]=sessionEvents([{id:1,status:'REALIZADA',registro_longitudinal_id:2,numero_sessao:1,data_agendada:'2026-10-12',data_realizacao:'2026-10-09',updated_at:'2026-10-09T15:00:00',registrado_em:'2026-10-09T14:55:47Z',profissional_nome:'Profissional teste',autor_nome:'Autor teste',proximos_passos:[]}]);
 assert.equal(event.data,'2026-10-09');assert.equal(event.created_at,'2026-10-09T14:55:47Z');assert.equal(event.metadata.answers.some(a=>a.field_id==='proximos'),false);
 assert.equal(new Date(event.created_at).toLocaleTimeString('pt-BR',{timeZone:'America/Cuiaba'}),'10:55:47');
 assert.equal(new Date(event.created_at).toLocaleTimeString('pt-BR',{timeZone:'UTC'}),'14:55:47');
})().catch(e=>{console.error(e);process.exitCode=1;});
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const FRONT = process.env.MENTAL_FRONT_URL || 'http://127.0.0.1:5177';
(async () => {
  const { wellbeingOverview, wellbeingSeries, wellbeingEvents, wellbeingDimensions } = await import('../src/pages/saudeMental/bemEstarPresentation.js');
  const make = (id, date, respostas) => ({id, data_hora: date, baseline: id === 1, respondente_pessoa_id: 18, registrador_profissional_id: 8, canal: 'PORTAL_PROFISSIONAL', modalidade: 'ASSISTIDO', respostas});
  const samples = [make(3, '2026-10-06T15:00:00Z', {humor:'BOM', trabalho:'MUITO_BOM', evento_descricao:'Descrição factual do último evento'}), make(1, '2026-10-01T12:00:00Z', {humor:'RUIM', trabalho:'REGULAR'}), make(2, '2026-10-03T12:00:00Z', {humor:'REGULAR', trabalho:'NAO_SE_APLICA', pedido_ajuda:'SIM'})];
  const series = wellbeingSeries(samples, wellbeingDimensions[0]);
  assert.deepEqual(series.map(x => x.value), ['RUIM','REGULAR','BOM']);
  assert.deepEqual(samples.map(x=>x.id), [3,1,2]); // adapter never mutates DTO
  assert.deepEqual(wellbeingSeries(samples, wellbeingDimensions[6]).map(x=>x.value), ['REGULAR',null,'MUITO_BOM']);
  assert.ok(!wellbeingDimensions.some(x=>['pedido_ajuda','evento_relevante','evento_descricao'].includes(x.key)));
  assert.deepEqual(wellbeingEvents(samples,'Pessoa teste',18).map(x=>x.id), ['CHECKIN:3','CHECKIN:2','CHECKIN:1']);
  assert.deepEqual(wellbeingSeries([],wellbeingDimensions[0]),[]);
  assert.equal(wellbeingSeries([make(4,'2026-10-07T12:00:00Z',{humor:'UNKNOWN'})],wellbeingDimensions[0])[0].value,null);
  const overview = wellbeingOverview([make(2,'2026-10-02T12:00:00Z',{humor:'BOM',ansiedade:'POUCA'}),make(1,'2026-10-01T12:00:00Z',{humor:'RUIM',ansiedade:'MUITA'})]);
  assert.deepEqual(overview.map(x=>[x.humor,x.ansiedade]),[[1,1],[3,3]]);
  assert.deepEqual(overview.map(x=>x.id),[1,2]);
  assert.equal(overview[0].sono,null);
  assert.equal(wellbeingOverview([make(1,'2026-10-01',{trabalho:'NAO_SE_APLICA',sono:'UNKNOWN'})])[0].trabalho,null);
  const browser = await chromium.launch({ channel:'chrome', headless:true });
  try {
    const page = await browser.newPage({viewport:{width:1440,height:1000}});
    page.setDefaultTimeout(10000);
    await page.addInitScript(()=>localStorage.setItem('access_token','synthetic-only'));
    let records=[], denied=false;
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{
      const u=new URL(route.request().url()); if(u.origin===FRONT)return route.continue();
      const reply=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
      if(u.pathname==='/me')return reply({id:99,nome:'Synthetic',perfil:'PROFISSIONAL',modulos:[]});
      assert.equal(route.request().method(),'GET');
      assert.match(u.pathname,/^\/saude-mental\/pessoas\/\d+\/contextos\/\d+$/);
      assert.equal(u.searchParams.get('instituicao_id'),'5');
      if(denied)return reply({detail:'Forbidden'},403);
      const other=u.pathname.includes('/19/')||u.pathname.endsWith('/10');
      return reply({pessoa_id:other?19:18,nome_completo:other?'Outra pessoa':'Pessoa teste',paciente_id:24,instituicao_id:5,instituicao_nome:'Instituição teste',contexto_assistencial_id:other?10:9,modulo_id:3,contexto_estado:'ABERTO',linha_estado:'ATIVA',data_inicio:'2026-01-01',data_fim:null,bem_estar:{pode_registrar:false,formulario:null,checkins:other?[]:records}});
    });
    const url=FRONT+'/saude-mental/pessoas/18/contextos/9?instituicao_id=5';
    await page.goto(url);
    await page.getByText('Nenhum Check-in registrado neste contexto.',{exact:true}).waitFor();
    assert.equal(await page.locator('.mental-record__chart').count(),0);
    const cards=page.locator('.mental-record__summary > div');
    assert.equal(await cards.nth(0).innerText(),'Intervenções\n-');
    assert.equal(await cards.nth(1).innerText(),'Check-ins de Bem-Estar\n0');
    assert.equal(await cards.nth(2).innerText(),'Último evento\n-\n-');
    assert.equal(await cards.nth(3).innerText(),'Resumo recente\n-');
    const timeline=page.locator('.mental-record__timeline');
    await timeline.getByText('Nenhum evento encontrado.').waitFor();
    const filters=timeline.getByRole('group',{name:'Filtrar eventos'});
    assert.equal(await filters.getByRole('button',{name:'Todos',exact:true}).getAttribute('aria-pressed'),'true');
    assert.equal(await filters.getByRole('button').count(),8);
    await filters.getByRole('button',{name:'Check-ins',exact:true}).click();
    await timeline.getByText('Nenhum Check-in encontrado para este filtro.').waitFor();
    await filters.getByRole('button',{name:'Todos',exact:true}).click();
    records=[samples[1]];await page.reload();
    await page.getByText('Um Check-in registrado.',{exact:false}).waitFor();
    assert.equal(await page.locator('#wellbeing-dimension').inputValue(),'all');
    assert.equal(await page.locator('.mental-record__series-table').count(),0);
    await page.locator('.recharts-legend-item').nth(6).waitFor();
    assert.equal(await page.locator('.recharts-legend-item').count(),7);
    assert.equal(await page.locator('.mental-record__chart .recharts-line-dots circle').count(),2);
    await page.locator('#wellbeing-dimension').selectOption('humor');
    assert.equal(await page.locator('.mental-record__series-table tbody tr').count(),1);
    assert.equal(await timeline.locator('article').count(),1);
    assert.equal(await cards.nth(1).innerText(),'Check-ins de Bem-Estar\n1');
    records=samples;await page.reload();
    await page.locator('.recharts-legend-item').nth(6).waitFor();
    assert.equal(await page.locator('.mental-record__chart .recharts-line-dots circle').count(),5);
    await page.locator('#wellbeing-dimension').selectOption('humor');
    await page.locator('.mental-record__series-table tbody tr').nth(2).waitFor();
    assert.deepEqual(await page.locator('.mental-record__series-table tbody tr td:nth-child(2)').allTextContents(),['Ruim','Regular','Bom']);
    assert.equal(await cards.nth(0).innerText(),'Intervenções\n-');
    assert.equal(await cards.nth(1).innerText(),'Check-ins de Bem-Estar\n3');
    assert.ok((await cards.nth(2).innerText()).includes(new Date(samples[0].data_hora).toLocaleString('pt-BR')));
    assert.equal(await cards.nth(3).innerText(),'Resumo recente\nDescrição factual do último evento');
    assert.equal(await page.locator('.mental-record__chart .recharts-line-dots circle').count(),3);
    assert.deepEqual(await page.locator('.mental-record__chart .recharts-yAxis-tick-labels .recharts-cartesian-axis-tick-value').allTextContents(), ['Muito ruim','Ruim','Regular','Bom','Muito bom']);
    const timelineBefore=await timeline.locator('article').allTextContents();
    assert.equal(await timeline.locator('.mental-timeline-event--checkin').count(),3);
    assert.equal(await timeline.getByText('Check-in Inicial · Baseline',{exact:true}).count(),1);
    await timeline.locator('article').last().getByText('Check-in Inicial · Baseline',{exact:true}).waitFor();
    assert.equal(await timeline.getByText('Modalidade: Assistida',{exact:true}).count(),3);
    for(const label of ['Check-ins','Todos']){
      await filters.getByRole('button',{name:label,exact:true}).click();
      assert.deepEqual(await timeline.locator('article').allTextContents(),timelineBefore);
    }
    await timeline.locator('article').first().getByText('Detalhes do registro').click();
    await timeline.locator('article').first().getByText('Humor: Bom',{exact:true}).waitFor();
    assert.ok((await timeline.innerText()).includes('Respondente: Pessoa teste'));
    assert.ok((await timeline.innerText()).includes('Canal: Portal Profissional'));
    await page.locator('#wellbeing-dimension').selectOption('trabalho');
    assert.deepEqual(await page.locator('.mental-record__series-table tbody tr td:nth-child(2)').allTextContents(),['Regular','Não se aplica','Muito bom']);
    assert.equal(await page.locator('.mental-record__chart .recharts-line-dots circle').count(),2);
    await page.screenshot({path:'/tmp/w3-longitudinal-desktop.png',fullPage:true});
    await page.setViewportSize({width:390,height:844});
    await page.waitForFunction(()=>document.documentElement.scrollWidth<=window.innerWidth);
    await page.screenshot({path:'/tmp/w3-longitudinal-mobile.png',fullPage:true});
    records=[make(1,'2026-10-01T12:00:00Z',Object.fromEntries(wellbeingDimensions.map(d=>[d.key,d.categories[0]])))];
    await page.reload();
    await page.locator('.recharts-legend-item').nth(6).waitFor();
    assert.equal(await page.locator('.mental-record__chart .recharts-line-dots circle').count(),7);
    records=[...records,make(2,'2026-10-02T12:00:00Z',Object.fromEntries(wellbeingDimensions.map(d=>[d.key,d.categories[4]])))];
    await page.reload();
    await page.locator('.mental-record__chart .recharts-line-dots circle').nth(13).waitFor();
    assert.equal(await page.locator('.mental-record__chart .recharts-line').count(),7);
    const dot=page.locator('.mental-record__chart .recharts-line-dots circle').first();
    await dot.hover({force:true});
    await page.locator('.mental-evolution-tooltip').waitFor();
    const tooltip=await page.locator('.mental-evolution-tooltip').innerText();
    assert.ok(tooltip.includes('Humor: Muito ruim'));
    assert.ok(tooltip.includes('Ansiedade / tensão: Nenhuma'));
    assert.ok(!tooltip.includes('score'));
    const legend=page.getByRole('group',{name:'Séries visíveis',exact:true});
    assert.equal(await legend.locator('button[aria-pressed="true"]').count(),7);
    const positions=()=>page.locator('.mental-record__chart .recharts-line-dots').evaluateAll(groups=>groups.map(g=>[...g.querySelectorAll('circle')].map(c=>[c.getAttribute('cx'),c.getAttribute('cy')])));
    const original=await positions();
    assert.deepEqual(original[0],original[3]); // Humor and Sono overlap exactly.
    await legend.getByRole('button',{name:'Humor',exact:true}).click();
    assert.equal(await page.locator('.mental-record__chart .recharts-line').count(),6);
    assert.equal(await legend.getByRole('button',{name:'Humor',exact:true}).getAttribute('aria-pressed'),'false');
    assert.deepEqual(await positions(),original.slice(1));
    await page.locator('.mental-record__chart .recharts-line-dots circle').first().hover({force:true});
    await page.locator('.mental-evolution-tooltip').waitFor();
    assert.ok(!(await page.locator('.mental-evolution-tooltip').innerText()).includes('Humor:'));
    assert.ok((await page.locator('.mental-evolution-tooltip').innerText()).includes('Ansiedade / tensão: Nenhuma'));
    await page.locator('#wellbeing-dimension').selectOption('humor');
    assert.equal(await page.locator('.mental-record__chart .recharts-line').count(),1);
    assert.equal(await page.locator('.mental-record__series-table tbody tr').count(),2);
    await page.locator('#wellbeing-dimension').selectOption('all');
    assert.equal(await legend.getByRole('button',{name:'Humor',exact:true}).getAttribute('aria-pressed'),'false');
    await legend.getByRole('button',{name:'Humor',exact:true}).focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('.mental-record__chart .recharts-line').count(),7);
    assert.deepEqual(await positions(),original);
    await page.locator('.mental-record__chart .recharts-line-dots circle').first().hover({force:true});
    await page.locator('.mental-evolution-tooltip').waitFor();
    assert.ok((await page.locator('.mental-evolution-tooltip').innerText()).includes('Humor: Muito ruim'));
    // All hidden remains recoverable through the legend.
    for(const button of await legend.getByRole('button').all())await button.click();
    assert.equal(await page.locator('.mental-record__chart .recharts-line').count(),0);
    for(const button of await legend.getByRole('button').all())await button.click();
    assert.equal(await page.locator('.mental-record__chart .recharts-line').count(),7);
    for(const width of [1440,768,390]){
      await page.setViewportSize({width,height:900});
      await page.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth);
      await page.screenshot({path:'/tmp/mental-multidimensional-'+width+'.png',fullPage:true});
    }
    // Provenance is not inferred from the currently viewed person or clinician.
    records=[{...make(7,'2026-10-07T12:00:00Z',{evento_descricao:'Texto extenso '.repeat(80),humor:'BOM'}),baseline:false,respondente_pessoa_id:999,canal:'CANAL_ORIGINAL',modalidade:'MODALIDADE_ORIGINAL'}];
    await page.reload();
    await timeline.getByText('Respondente: Identificação não disponível',{exact:true}).waitFor();
    await timeline.getByText('Canal: CANAL_ORIGINAL',{exact:true}).waitFor();
    await timeline.getByText('Modalidade: MODALIDADE_ORIGINAL',{exact:true}).waitFor();
    assert.equal(await timeline.getByText('Check-in Inicial · Baseline',{exact:true}).count(),0);
    await timeline.getByText('Detalhes do registro').click();
    await timeline.getByText('Identificação do profissional registrador: 8',{exact:true}).waitFor();
    for(const width of [1440,768,390]){
      await page.setViewportSize({width,height:900});
      await page.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth);
      await page.screenshot({path:'/tmp/mental-timeline-'+width+'.png',fullPage:true});
    }
    for(const path of ['/saude-mental/pessoas/18/contextos/10','/saude-mental/pessoas/19/contextos/9']) {
      await page.goto(FRONT+path+'?instituicao_id=5');
      await page.getByText('Nenhum Check-in registrado neste contexto.',{exact:true}).waitFor();
      assert.equal(await page.locator('.mental-record__timeline article').count(),0);
    }
    denied=true;await page.goto(url);await page.getByRole('alert').waitFor();
    assert.equal(await page.locator('.mental-record__timeline').count(),0);
    assert.deepEqual(errors,[]);
    console.log('LONGITUDINAL_PASS: zero/um/múltiplos, série ordinal sem score, lacunas, Timeline ordenada, proveniência, troca Pessoa/contexto, negação, somente GET contextual e responsividade.');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
