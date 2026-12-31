const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../v18.7.4.html'),'utf8');
const code=html.slice(html.indexOf('  // V18.7.4 RC:'),html.indexOf('  const NOTIF_OUTBOX_KEY='));
const clone=x=>JSON.parse(JSON.stringify(x));
const server=new Map();let calls=[],clock=0;
function makeDevice(storage=new Map(),initial=[]){
  let vehicles=clone(initial);const ls={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
  const context={console:{warn:()=>{}},navigator:{onLine:true},localStorage:ls,cloud:{ready:true,_userId:'same-user',cache:new Map()},workspace:'oficina-sinop',key:(t,id)=>t+'|'+id,enc:encodeURIComponent,
    current:()=>({id:'same-user'}),state:()=>({vehicles,team:[],catalog:[],treatments:[],suggestions:[],closures:[],presentation:[]}),
    mapPayload:(t,r)=>r.payload,persistLocalOnly:()=>{},notice:()=>{},setTimeout:()=>0,clearTimeout:()=>{},window:{__oficinaCloudApplyState:g=>{vehicles=clone(g.vehicles)},setSyncStatus:()=>{},renderAll:()=>{}},
    restRequest:async (p,o={})=>{
      if(!context.navigator.onLine)throw Error('offline');let q=new URLSearchParams(p.split('?')[1]||''),method=o.method||'GET';
      const id=q.get('entity_id')?.slice(3),type=q.get('entity_type')?.slice(3),k=type+'|'+id;calls.push([method,p]);
      if(method==='GET'){
        if(id)return server.has(k)?[clone(server.get(k))]:[];
        let values=[...server.values()].filter(r=>!type||r.entity_type===type);
        if(q.has('payload->>placa'))values=values.filter(r=>r.payload.placa===q.get('payload->>placa').slice(3)&&r.payload.data===q.get('payload->>data').slice(3));
        return clone(values.slice(Number(q.get('offset')||0),Number(q.get('offset')||0)+Number(q.get('limit')||200)));
      }
      if(method==='POST'){const r=o.body[0],key=r.entity_type+'|'+r.entity_id;if(server.has(key))throw Error('duplicate');server.set(key,{...clone(r),updated_at:'t'+ ++clock});return [clone(server.get(key))]}
      const r=server.get(k);if(!r||q.get('updated_at')!=='eq.'+r.updated_at)return [];
      if(method==='DELETE'){server.delete(k);return [clone(r)]}
      server.set(k,{...r,...clone(o.body),updated_at:'t'+ ++clock});return [clone(server.get(k))];
    }
  };
  vm.createContext(context);vm.runInContext(code+'\nobserved=stateMap();selectJournal(cloud._userId);globalThis.api={syncNow,loadAll,queueSync,pending:()=>pending.size};',context);
  return {c:context,api:context.api,storage,vehicles:()=>vehicles,edit:f=>{f(vehicles);context.api.queueSync()}};
}
function json(x){return JSON.stringify(x)}
let count=0;function ok(name){console.log('PASS '+name);count++}
(async()=>{
  const a=makeDevice(),b=makeDevice();
  await a.api.loadAll();await b.api.loadAll();assert.equal(calls.filter(x=>x[0]!=='GET').length,0);ok('nuvem vazia não recebe seed automático');
  a.edit(v=>v.push({id:'1',placa:'ABC1D23',data:'2026-12-31',etapa:'Aguardando chegada',relato:'inicial',services:[]}));
  await a.api.syncNow();await b.api.loadAll();assert.equal(b.vehicles().length,1);ok('dois aparelhos mesma conta recebem inclusão');
  calls=[];await b.api.syncNow(true);assert.equal(calls.filter(x=>x[0]!=='GET').length,0);ok('sincronização forçada não reenvia registros');
  a.edit(v=>v[0].etapa='Em serviço');b.edit(v=>v[0].relato='novo relato');await a.api.syncNow();await b.api.syncNow();await a.api.loadAll();assert.equal(a.vehicles()[0].etapa,'Em serviço');assert.equal(a.vehicles()[0].relato,'novo relato');ok('edições em campos independentes são conciliadas');
  a.edit(v=>v[0].etapa='Em lavagem');b.edit(v=>v[0].etapa='Concluído');await a.api.syncNow();await assert.rejects(b.api.syncNow());assert.equal(b.api.pending(),1);assert.equal(server.get('vehicles|1').payload.etapa,'Em lavagem');assert.equal(b.vehicles()[0].etapa,'Concluído');ok('conflito preserva nuvem e alteração local');
  const d=makeDevice();await d.api.loadAll();d.c.navigator.onLine=false;d.edit(v=>v[0].relato='offline');assert.equal(d.api.pending(),1);await assert.rejects(d.api.syncNow());const reload=makeDevice(d.storage,d.vehicles());assert.equal(reload.api.pending(),1);await reload.api.syncNow();assert.equal(server.get('vehicles|1').payload.relato,'offline');ok('fila offline persiste após recarregar e envia ao reconectar');
  const e=makeDevice();await e.api.loadAll();e.edit(v=>v.push({id:'dupe',placa:'ABC1D23',data:'2026-12-31'}));await assert.rejects(e.api.syncNow());assert.equal(server.has('vehicles|dupe'),false);ok('duplicidade já existente de placa/data não gravada');
  const f=makeDevice();await f.api.loadAll();f.edit(v=>v.splice(0,1));await f.api.syncNow();assert.equal(server.size,0);ok('exclusão explícita confirmada');
  for(let i=0;i<405;i++)server.set('vehicles|'+i,{entity_type:'vehicles',entity_id:String(i),payload:{id:String(i),placa:'TEST',data:'2026-12-31'},updated_at:'t'+i});
  const g=makeDevice();await g.api.loadAll();assert.equal(g.vehicles().length,405);ok('paginação acima de 200 registros');
  // Real importer functions, isolated in a VM; use fake agenda, catalog and sync.
  const agenda=html.match(/<script id="ajc-importador-agenda-completo-v1873">([\s\S]*?)<\/script>/)[1];
  const csv=html.slice(html.indexOf('function parseCSVMatrix(text){'),html.indexOf('// Mantidas apenas por compatibilidade;'));
  let vehicles=[],notifs=[],fields=new Map();const context={console,Date,Array,Set,Map,JSON,Math,Number,String,
    norm:v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,''),
    cleanPlate:v=>String(v??'').toUpperCase().replace(/[^A-Z0-9]/g,''),isValidAgendaPlate:v=>/^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(v),localISO:d=>d.toISOString().slice(0,10),
    fixedAgendaStartIndex:()=>-1,rowsFromFixedAgendaMatrix:null,importarAgendaAutomatica:null,lerArquivoAgenda:null,baixarModeloCSV:null,
    requireAccess:v=>v,isAdmin:()=>true,isChefe:()=>false,isControle:()=>false,isAgendamento:()=>false,selectedDate:()=> '2026-12-31',tomorrow:()=> '2026-12-31',clientePrimeiroNome:v=>v.split(' ')[0],uid:()=>String(vehicles.length+1),cleanCode:v=>v.trim(),
    veiculos:vehicles,ensureService:(v,c)=>{if(!v.services.some(s=>s.code===c))v.services.push({code:c,events:[]})},
    $:id=>{if(!fields.has(id))fields.set(id,{value:id==='#agendaData'?'2026-12-31':''});return fields.get(id)},document:{readyState:'loading',addEventListener:()=>{}},navigator:{onLine:true},
    persist:()=>{},renderCarteiraConsultoras:()=>{},switchTab:()=>{},setSyncStatus:()=>{},toast:()=>{},window:{oficinaCloud:{ready:true,syncNow:async()=>true,notifyConsultant:async(...args)=>notifs.push(args),flushNotificationOutbox:async()=>{}}}};
  context.oficinaCloud=context.window.oficinaCloud;vm.createContext(context);
  vm.runInContext(csv+agenda.replace(/\}\)\(\);\s*$/,'globalThis.parsers={parseAgendaDate,parseAgendaTime,mapAgendaMatrix,parseCSVMatrix};})();'),context);
  const p=context.parsers;
  assert.equal(p.parseAgendaDate(46387),'2026-12-31');assert.equal(p.parseAgendaDate('31/02/2026'),'');assert.equal(p.parseAgendaTime('08:30:00'),'08:30');assert.equal(p.parseAgendaTime('29:00'),'');ok('datas Excel sem deslocamento de fuso; data/hora inválida rejeitada');
  let rows=p.mapAgendaMatrix(p.parseCSVMatrix('Relatório gerado\nData;Horário;Cliente;Placa;Modelo;Consultor Técnico;Observações;Telefone;OS;Código 1;Código 2\n31/12/2026;08:30;Cliente Teste;ABC1D23;CRETA;Kelly;"linha 1\nlinha 2, ok";001234;000123;001;002'));
  assert.equal(rows.length,1);assert.equal(rows[0].relato,'linha 1\nlinha 2, ok');assert.equal(rows[0].codigos,'001; 002');assert.equal(rows[0].os,'000123');ok('CSV com preâmbulo, aspas, multiline, zeros e códigos múltiplos');
  await context.importarAgendaAutomatica(rows);assert.equal(vehicles.length,1);assert.equal(vehicles[0].services.length,2);vehicles[0].etapa='Em serviço';vehicles[0].services[0].events.push('start');await context.importarAgendaAutomatica(rows);assert.equal(vehicles.length,1);assert.equal(vehicles[0].etapa,'Em serviço');assert.equal(vehicles[0].services[0].events.length,1);assert.equal(notifs.length,1);ok('reimportação idempotente, etapa e apontamento mantidos');
  console.log(count+' cenários aprovados');
})().catch(e=>{console.error(e);process.exitCode=1});
