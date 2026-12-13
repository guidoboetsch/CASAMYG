'use strict';
const find=x=>document.getElementById(x), ownerLabels={shared:'Compartido',guido:'Solo Guido',maria:'Solo María'};
const money=(x,cur)=>new Intl.NumberFormat('es-AR',{style:'currency',currency:cur,currencyDisplay:'code'}).format(x/100);
const node=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e};
const taxRows=month=>month.taxId?month.charges.filter(r=>r.kind==='tax').map(r=>({...r,id:month.taxId,owner:'shared',cat:'Impuestos'})):[];
const calc=(rows,overrides={})=>{
 const C={ARS:{total:0,shared:0,guido:0,maria:0},USD:{total:0,shared:0,guido:0,maria:0}}, groups=new Map();
 for(const r of rows){const k=overrides[r.pair||r.id]||r.owner, s=C[r.cur];s.total+=r.v;s[k]+=r.v;const g=groups.get(r.cat)||{ARS:0,USD:0};g[r.cur]+=r.v;groups.set(r.cat,g)}
 for(const s of Object.values(C)){let a=Math.ceil(s.shared/2);s.guido+=a;s.maria+=s.shared-a}
 return {C,groups};
};
import {setupManual,setupImport} from './import.mjs?v=7';
import {mergeMonths,statementsFor,duplicate,calendarMonths,houseDate,pendingDebts} from './statement.mjs?v=7';
import {openVault} from './vault.mjs?v=3';
import {icon,mark,symbol} from './icons.mjs';
const people={guido:'Guido',maria:'María'};
const names=Object.keys(people);
const dateFormat=new Intl.DateTimeFormat('es-AR',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Argentina/Buenos_Aires'});
const perspective=find('perspective');
const badge=find('profile-name');
const picker=find('identity');
function profilePicture(src){
 const image=node('img','profile-picture');
 image.src=src;
 image.alt='';
 return image;
}
const storageKey=slot=>'casamyg.person.'+slot;
function identify(slot,ask=false){
 const key=storageKey(slot);
 if(!ask){
  try{
   const saved=localStorage.getItem(key);
   if(names.includes(saved))return Promise.resolve(saved);
  }catch{}
 }
 find('access').hidden=true;
 find('panel').hidden=true;
 find('login').hidden=false;
 picker.hidden=false;
 picker.querySelector('button').focus();
 return new Promise(resolve=>{
  picker.onclick=event=>{
   const person=event.target.closest('button')?.dataset.person;
   if(!names.includes(person))return;
   try{localStorage.setItem(key,person)}catch{}
   picker.onclick=null;
   picker.hidden=true;
   find('login').hidden=true;
   find('panel').hidden=false;
   resolve(person);
  };
 });
}
for(const [id,key] of Object.entries({'nav-summary':'chart','nav-cards':'card','nav-info':'home','nav-activity':'clock','card-guido':'card','card-maria':'card'})){
 find(id).prepend(icon(key));
}
mark(find('prior-title'),'clock');
mark(find('groups').previousElementSibling,'chart');
mark(find('activity-pane').querySelector('h2'),'clock');


const form=find('access');
form.addEventListener('submit',async event=>{
 event.preventDefault();
 const button=form.querySelector('button');
 button.disabled=true;
 button.textContent='Abriendo…';
 try{
  const vault=await openVault(find('code').value.trim());
  const [months,illustrations]=await Promise.all([
   vault.read('summary'),
   vault.readIllustrations().catch(()=>null)
  ]);
  if(illustrations){
   for(const name of names){
    const placeholder=picker.querySelector('[data-person="'+name+'"] span');
    if(illustrations[name])placeholder.replaceWith(profilePicture(illustrations[name]));
   }
   const house=find('identity-house');
   house.src=illustrations.casa;
   house.hidden=false;
  }
  find('code').value='';
  const person=await identify(vault.profile.slot);
  find('login').hidden=true;
  find('panel').hidden=false;
  const portrait=find('portrait');
  if(illustrations?.casa){
   portrait.src=illustrations.casa;
   portrait.alt='Ilustración de la fachada de nuestra casa';
   find('memory').hidden=false;
  }else{
   vault.read('portrait').then(blob=>{
    portrait.src=URL.createObjectURL(blob);
    find('memory').hidden=false;
   }).catch(()=>{ /* La foto es opcional para consultar gastos. */ });
  }
  await boot(vault,months,person,illustrations);
 }catch{
  find('error').textContent='No se pudo entrar. Revisá la clave y tu conexión.';
 }finally{button.disabled=false;button.textContent='Entrar a casa'}
});
async function boot(vault,months,person,illustrations){
 const select=find('month'),status=find('status'),filter=find('filter');
 const profile=vault.profile;
 const original=months;
 let imports={},lastState={},archived={},pending=[];
 const rebuildMonths=()=>{
  const current=select.value;
  months=calendarMonths(mergeMonths(original,imports,archived));
  select.replaceChildren(...Object.keys(months).sort().reverse().map(key=>new Option(months[key].label,key)));
  if(months[current])select.value=current;
  if(data)data=months[select.value];
 };
 let records={}, editing=null, events=[], acting=person, selected=person;
 const renderActivity=()=>{
  const list=find('events'), author=find('by-person').value;
  list.replaceChildren();
  for(const event of events){
   if(author&&author!==event.author)continue;
   const article=node('article','event');
   const body=node('div'),meta=node('div','event-meta');
   meta.append(node('strong','',people[event.author]),node('time','',dateFormat.format(event.at)));
   body.append(meta,node('strong','',event.title));
   for(const [field,before,after] of event.details){
    const line=node('div','change');
    if(field)line.append(node('span','',field+' · '));
    line.append(node('span','previous',before||'Sin dato'),node('span','',' → '),node('strong','',after||'Sin dato'));
    body.append(line);
   }
   article.append(icon(event.icon),body);
   list.append(article);
  }
  if(!list.childElementCount)list.append(node('p','empty',author?'Todavía no hay cambios de '+people[author]+'.':'Acá van a aparecer los cambios que hagan en los repartos y las fichas.'));
 };
 find('by-person').onchange=renderActivity;
 const applyChanges=all=>{
  lastState=all;
  imports=all.imports||{};
  archived=all.archivedStatements||{};
  rebuildMonths();
  records=all.records||{};
  owners=all[select.value]||{};
  events=all.activity||[];
 };
 async function update(makeEvent){
  const author=acting;
  ++req;
  for(let attempt=0;attempt<3;attempt++){
   const all=await vault.read('changes/payload');
   const event=makeEvent(all);
   if(event){
    all.activity=[{...event,at:Date.now(),author},...all.activity||[]];
    try{await vault.save(all)}
    catch(error){if(error.message==='conflict'&&attempt<2)continue;throw error}
   }
   applyChanges(all);
   if(data)cards()
   return Boolean(event);
  }
 }

 let data=null, owners={}, busy=false, req=0, view='summary', card='all';
 const setPressed=(id,active)=>find(id).setAttribute('aria-pressed',String(active));
 const showView=()=>{
  const showingCards=view==='cards';
  const activity=view==='activity', personal=view==='summary'||showingCards;
  find('open-pdf').parentElement.hidden=!personal;
  find('activity-pane').hidden=!activity;
  setPressed('nav-activity',activity);
  if(activity)renderActivity();
  find('info-pane').hidden=view!=='info';
  find('summary-pane').hidden=view!=='summary';
  pending=data&&personal?pendingDebts(months,select.value):[];
  const prior=view==='summary'?pending.filter(r=>r.monthKey!==select.value):[];
  find('prior-debts').hidden=!prior.length;
  find('prior-rows').replaceChildren(...prior.map(priorDebtRow));
  const hasMovements=Boolean(data&&(data.rows.length||data.charges.length));
  find('metrics').hidden=view!=='summary'||!hasMovements;
  find('category-panel').hidden=find('bank').hidden=!hasMovements;
  find('empty-month').hidden=!data||hasMovements;
  find('empty-month').querySelector('h2').textContent=data?.reference?'Sin cierres de tarjeta ni gastos manuales este mes':'Este mes todavía está vacío';
  find('excel-reference').hidden=view!=='summary'||!data?.reference;
  find('source').hidden=!personal||!hasMovements;
  find('month').closest('.filters').hidden=!personal;
  document.querySelector('.intro h1').textContent=activity?'Actividad':view==='info'?'Casa y autos':showingCards?'Tarjetas y gastos':'Gastos del mes';
  setPressed('nav-info',view==='info');
  if(view==='info'&&!editing&&data)renderInfo();
  find('cards-pane').hidden=!showingCards;
  setPressed('nav-summary',view==='summary');setPressed('nav-cards',showingCards);
  if(!showingCards||!data){find('rows').replaceChildren();return;}
  find('card-switcher').hidden=false;
  find('card-total').hidden=false;
  for(const name of ['all','guido','maria','manual','debt'])setPressed('card-'+name,card===name);
  find('card-debt').textContent='Pendientes ('+pending.length+')';
  find('rows-title').textContent=card==='debt'?'Deudas pendientes':card==='all'?'Todos los movimientos':card==='manual'?'Gastos manuales':'Tarjetas de '+people[card];
  find('row-hint').textContent=card==='debt'?'Incluye las deudas de este mes y de meses anteriores. Cada gasto cuenta solo en su mes de origen.':card==='manual'?'El pago y el reparto se anotan por separado.':'Los impuestos y los intereses aparecen en Resumen.';
  showRows();
 };
 const saveOwner=async(month,id,owner)=>{
  const row=months[month].rows.find(r=>r.id===id);
  await update(all=>{
   const previous=all[month]?.[id]||row?.owner||'shared';
   if(previous===owner)return null;
   all[month]={...all[month],[id]:owner};
   return {title:[row?.name||'Impuestos',row?.date,months[month].label].filter(Boolean).join(' · '),
    icon:symbol(row?.cat||'Impuestos'),details:[['Reparto',ownerLabels[previous],ownerLabels[owner]]]};
  });
 };
 const fmtPair=(C,key)=>[money(C.ARS[key],'ARS'),C.USD[key]!==0?money(C.USD[key],'USD'):''].filter(Boolean);
 const cards=()=>{
  const {C,groups}=calc([...data.rows,...taxRows(data)],owners);
  const self=selected, other=self==='guido'?'maria':'guido', otherName=other==='maria'?'María':'Guido';
  const items=[['Parte de '+people[self],self,'Gastos propios y mitad de lo compartido.'],['Parte de '+otherName,other,'Gastos propios y mitad de lo compartido.'],['Total del mes','total','Suma de los importes asignados a los dos.'],['Compartidos','shared','Importe total, antes de dividirlo.']];
  find('metrics').replaceChildren(...items.map(([label,key,note],i)=>{const d=node('div','metric'+(i===0?' metric-you':''));d.append(mark(node('span','',label),['person','person','wallet','people'][i]),...fmtPair(C,key).map(v=>node('b','',v)),node('small','',note));return d}));
  find('groups').replaceChildren(...[...groups.entries()].sort((a,b)=>b[1].ARS-a[1].ARS||b[1].USD-a[1].USD).map(([label,a])=>{const d=node('div','group');d.append(mark(node('span','',label)),node('strong','amount',[a.ARS?money(a.ARS,'ARS'):'',a.USD?money(a.USD,'USD'):''].filter(Boolean).join(' + ')||money(0,'ARS')));return d}));
 };
 const bank=()=>{
  const box=find('bank');box.replaceChildren();
  if(data.hist){box.append(mark(node('h2','','Ajustes fuera del reparto')),node('p','','Splitwise queda separado. El total histórico de María tal como aparecía en el Excel fue '+money(data.recorded,'ARS')+'.'));
   for(const r of data.charges)appendCharge(box,r);return;
  }
  const taxes=taxRows(data), other=data.charges.filter(r=>r.kind!=='tax');
  if(taxes.length){
   const total=taxes.reduce((a,r)=>(a[r.cur]=(a[r.cur]||0)+r.v,a),{});
   box.append(mark(node('h2','','Impuestos')),node('p','','Incluye el IVA. Se reparten juntos.'));
   const line=node('div','group tax-control'), label=node('label','','Total de impuestos'), dd=node('select');
   dd.id='tax-owner';label.htmlFor=dd.id; for(const [value,name] of Object.entries(ownerLabels)){const o=node('option','',name);o.value=value;dd.append(o);}
   const id=data.taxId;dd.value=owners[id]||'shared';dd.disabled=busy;
   dd.addEventListener('change',async()=>{if(busy){dd.value=owners[id]||'shared';return}const key=select.value,v=dd.value,old=owners[id];
    busy=true;dd.disabled=true;select.disabled=true;owners[id]=v;cards();status.textContent='Guardando reparto…';
    try{await saveOwner(key,id,v);status.textContent='Reparto de impuestos guardado.'}
    catch{if(old)owners[id]=old;else delete owners[id];cards();status.textContent='No se guardó el cambio. Probá de nuevo.'}
    finally{busy=false;select.disabled=false;bank();showView();}
   });
   label.append(node('strong','',Object.entries(total).map(([cur,v])=>money(v,cur)).join(' + ')));
   line.append(label,profile.canEdit?dd:node('span','allocation',ownerLabels[dd.value]));box.append(line);for(const r of taxes)appendCharge(box,r);
  }
  if(other.length){const extra=node('section','extra-charges');extra.append(mark(node('h2','','Intereses y otros cargos')),node('p','','Fuera del reparto de impuestos.'));for(const r of other)appendCharge(extra,r);box.append(extra);}
  if(!taxes.length&&!other.length)box.append(mark(node('h2','','Cargos del banco')),node('p','','No hay cargos en este cierre.'));
 };
 function appendCharge(box,r){const line=node('div','group');line.append(mark(node('span','',[r.name,r.origin].filter(Boolean).join(' · '))),node('strong','amount',money(r.v,r.cur)));box.append(line);}
 function paymentLabel(r){
  if(!r.manual)return r.holder;
  if(!r.creditor)return 'Pagó: '+r.holder;
  return (r.paid?'Pagada':'Pendiente')+' · '+r.holder+' → '+r.creditor;
 }
 function paymentButton(r,monthKey){
  const toggle=node('button','debt-toggle',r.paid?'Volver a pendiente':'Marcar como pagada');
  toggle.type='button';
  toggle.setAttribute('aria-label',toggle.textContent+' · '+r.name+' · '+months[monthKey].label);
  toggle.disabled=busy;
  toggle.onclick=async()=>{
   if(busy)return;
   busy=true;select.disabled=true;toggle.disabled=true;
   try{
    await update(all=>{
     const item=all.imports[r.id].items[0];
     if(Boolean(item.paid)!==Boolean(r.paid))return null;
     item.paid=!item.paid;
     return {title:r.name+' · '+r.creditor+' · '+months[monthKey].label,icon:'wallet',details:[['Estado',r.paid?'Pagada':'Pendiente',item.paid?'Pagada':'Pendiente']]};
    });
    status.textContent='Estado actualizado. El total del mes sigue igual.';
   }catch{status.textContent='No se pudo guardar el cambio.'}
   finally{busy=false;select.disabled=false;renderMonth()}
  };
  return toggle;
 }
 function priorDebtRow(r){
  const row=node('div','row prior-debt'),left=node('div');
  const allocation=ownerLabels[lastState[r.monthKey]?.[r.id]||r.owner];
  left.append(mark(node('strong','',r.name),symbol(r.cat)),
   node('span','meta',[months[r.monthKey].label,r.holder+' → '+r.creditor,allocation].join(' · ')));
  row.append(left,node('strong','amount',money(r.v,r.cur)),paymentButton(r,r.monthKey));
  return row;
 }
 const showRows=()=>{
  const q=filter.value.trim().toLocaleLowerCase('es-AR'),list=find('rows');list.replaceChildren();
  const sums={ARS:0,USD:0};
  for(const r of card==='debt'?pending:data.rows){
   if(card==='manual'&&!r.manual)continue;
   if(people[card]&&(r.manual||r.holder!==people[card]))continue;
   if(q&&![r.name,r.cat,r.holder,r.creditor||'',r.origin||'',r.review||'',months[r.monthKey]?.label||''].join(' ').toLocaleLowerCase('es-AR').includes(q))continue;
   sums[r.cur]+=r.v;
   if(card==='debt'&&r.monthKey!==select.value){
    list.append(priorDebtRow(r));
    continue;
   }
   const row=node('div','row'),left=node('div'),dd=node('select');
   left.append(mark(node('strong','',r.name),symbol(r.cat)),node('span','meta',[r.date,r.origin||(data.hist?'Excel':'Tarjeta'),paymentLabel(r),r.cat,r.author?'Cargó '+people[r.author]:''].filter(Boolean).join(' · ')));
   if(r.creditor)left.append(paymentButton(r,select.value));
   if(r.review)left.append(node('span','meta warn',r.review));
   if(r.pair)left.append(node('span','meta','Sigue la asignación de la compra original.'));
   else if(r.linked)left.append(node('span','meta','También cambia la devolución asociada.'));
   dd.setAttribute('aria-label','Reparto de '+r.name+(r.date?' del '+r.date:''));
   for(const [value,label] of Object.entries(ownerLabels)){const o=node('option','',label);o.value=value;dd.append(o)}
   const id=r.pair||r.id; dd.value=owners[id]||r.owner;dd.disabled=!!r.pair||busy;
   dd.addEventListener('change',async()=>{if(busy){dd.value=owners[id]||r.owner;return}const key=select.value,v=dd.value,old=owners[id];busy=true;for(const input of list.querySelectorAll('select'))input.disabled=true;select.disabled=true;owners[id]=v;cards();status.textContent='Guardando reparto…';
     try{await saveOwner(key,id,v);status.textContent='Reparto guardado.'}
     catch{if(old)owners[id]=old;else delete owners[id];cards();status.textContent='No se guardó el cambio. Probá de nuevo.'}
     finally{busy=false;select.disabled=false;bank();showView();}
   });row.append(left,node('strong','amount',money(r.v,r.cur)),profile.canEdit?dd:node('span','allocation',ownerLabels[dd.value]));list.append(row);
  }
  const visible=Object.entries(sums).filter(([,v])=>v).map(([cur,v])=>money(v,cur));
  find('card-total').textContent=(card==='debt'?'Pendiente de pago: ':'Total visible: ')+(visible.join(' + ')||money(0,'ARS'));
  if(!list.childElementCount)list.append(node('p','empty',card==='debt'&&!q?'No hay deudas pendientes.':'No hay movimientos que coincidan.'));
 };
 const vehicle={model:'Modelo y año',plate:'Patente',insurance:'Aseguradora',policy:'Póliza',expires:'Vencimiento del seguro',vtv:'Vencimiento de VTV',service:'Próximo service',assistance:'Auxilio mecánico'};
 const sheets=[
  ['house','Casa',{address:'Dirección',electric:'Luz',gas:'Gas',water:'Agua',internet:'Internet y TV',alarm:'Alarma',insurance:'Seguro de hogar',expires:'Vencimiento del seguro',contact:'Contacto útil'},['Flow Donizetti','Personal Donizetti','Alarma Verisure']],
  ['fiat','Fiat',vehicle,['Seguro Fiat']],
  ['peugeot','Peugeot',vehicle,['Seguro Peugeot']]
 ];
 const renderInfo=()=>{
  const container=find('info-pane');
  container.replaceChildren();
  for(const [id,title,fields,expenses] of sheets){
   const box=node('form','panel sheet'), values=records[id]||{}, active=editing===id;
   const head=node('div','sheet-head');
   head.append(mark(node('h2','',title)));
   const action=(text,fn)=>{
    const b=node('button','',text);b.type='button';b.onclick=fn;b.disabled=busy;head.append(b);
   };
   if(profile.canEdit&&!editing)action('Editar',()=>{editing=id;renderInfo()});
   if(active)action('Cancelar',()=>{editing=null;renderInfo()});
   box.append(head);
   for(const [key,label] of Object.entries({...fields,notes:'Notas'})){
    const line=node(active?'label':'div','detail'), value=values[key]||'';
    line.append(mark(node('span','',label)));
    if(active){
     const input=node(key==='notes'?'textarea':'input');
     input.name=key;input.maxLength=key==='notes'?600:140;
     if(['expires','vtv'].includes(key))input.type='date';
     input.value=value;line.append(input);
    }else{
     const date=value&&['expires','vtv'].includes(key);
     const item=node('strong',value?'':'pending',date?value.split('-').reverse().join('/'):value||'Sin cargar');
     if(date&&new Date(value+'T23:59:59')<new Date()){item.className='warn';item.append(' · Vencido')}
     line.append(item);
    }
    box.append(line);
   }
   if(active){
    const submit=node('button','save','Guardar cambios');submit.type='submit';
    const message=node('div','feedback');message.setAttribute('role','status');
    box.append(submit,message);
    box.onsubmit=async event=>{
     event.preventDefault();if(busy)return;
     const draft=Object.fromEntries(new FormData(box));
     busy=true;message.textContent='Guardando…';
     box.querySelectorAll('button,input,textarea').forEach(el=>el.disabled=true);
     try{
      const changed=await update(latest=>{
       const current={...latest.records?.[id]},details=[];
       for(const [key,value] of Object.entries(draft)){
        const before=current[key]||'';
        if(value===(values[key]||'')||value===before)continue;
        details.push([fields[key]||'Notas',before,value]);
        current[key]=value;
       }
       if(!details.length)return null;
       latest.records={...latest.records,[id]:current};
       return {title:'Ficha · '+title,icon:symbol(title),details};
      });
      editing=null;
      status.textContent=changed?'Ficha guardada.':'Sin cambios.';
     }catch{message.textContent='No se guardó. Revisá la conexión y volvé a intentar.'}
     finally{busy=false;bank();if(!editing)renderInfo();else box.querySelectorAll('button,input,textarea').forEach(el=>el.disabled=false)}
    };
   }else{
    box.append(node('h3','','Últimos gastos registrados'));
    for(const name of expenses){
     const month=Object.values(months).reverse().find(m=>m.rows.some(r=>r.name===name));
     if(!month)continue;
     const r=month.rows.find(row=>row.name===name);
     const line=node('div','detail');
     line.append(mark(node('span','',name+' · '+month.label)),node('strong','',money(r.v,r.cur)));
     box.append(line);
    }
   }
   container.append(box);
  }
 };
 function renderMonth(){
  const reference=data.reference;
  const lines=find('excel-lines');
  lines.replaceChildren();
  if(reference){
   for(const r of [...reference.rows,...reference.charges])appendCharge(lines,r);
   lines.append(node('p','','Total de María registrado en el Excel: '+money(reference.recorded,'ARS')));
  }
  const dates=new Set(Object.entries(imports).filter(([id,b])=>!archived[id]&&!b.manual&&b.close.slice(0,7)===select.value)
   .map(([,b])=>b.close).sort().map(date=>date.split('-').reverse().join('/')));
  if(data.close)dates.add(data.close);
  const missing=(lastState.expectedClosings||[]).filter(({date,bank})=>
   date.startsWith(select.value)&&!Object.entries(imports).some(([id,b])=>
    !archived[id]&&!b.manual&&b.close===date&&(!b.bank||b.bank.toLowerCase().includes(bank.toLowerCase()))));
  find('missing-close').textContent=missing.map(({date,bank})=>'Falta el resumen de '+bank+' con cierre el '+date.split('-').reverse().join('/')+'.').join(' ');
  find('missing-close').hidden=!missing.length;
  find('source').textContent=data.hist?'Historial del Excel. Los importes antiguos están agrupados por concepto.':dates.size?'Cierres de tarjeta · '+[...dates].join(' · '):data.rows.length?'Gastos manuales':'Sin movimientos cargados';
  cards();bank();showView();
 }
 const choose=async (initialLoad=false)=>{
  const initial=++req;status.textContent='Cargando mes…';data=null;find('missing-close').hidden=true;find('excel-reference').hidden=true;find('excel-reference').open=false;find('prior-debts').hidden=true;filter.value='';find('metrics').replaceChildren();find('groups').replaceChildren();find('rows').replaceChildren();find('bank').replaceChildren();find('card-total').hidden=true;find('card-switcher').hidden=true;find('rows-title').textContent='Movimientos';find('row-hint').textContent='';
  try{const changes=await vault.read('changes/payload');if(initial!==req)return;applyChanges(changes);if(initialLoad)select.value=houseDate().slice(0,7);data=months[select.value];owners=changes[select.value]||{};status.textContent='';renderMonth();}
  catch{if(initial===req)status.textContent='No se pudo abrir el mes. Cambiá de mes o recargá.'}
 };
 for(const name of ['summary','cards','info','activity'])find('nav-'+name).addEventListener('click',()=>{if(busy)return;view=name;status.textContent='';filter.value='';showView();if(view==='activity')refresh()});
 for(const name of ['all','guido','maria','manual','debt'])find('card-'+name).addEventListener('click',()=>{card=name;filter.value='';showView()});
 select.addEventListener('change',()=>choose());filter.addEventListener('input',()=>{if(data&&view==='cards')showRows()});select.disabled=true;showView();
 function setPerspective(value){
  selected=perspective.value=value;
  card=view==='cards'?value:'all';
  filter.value='';
  if(data)cards();
  showView();
 }
 function showIdentity(){
  const avatar=illustrations?.[acting];
  badge.replaceChildren(avatar?profilePicture(avatar):icon('person'),people[acting],icon('down'));
  badge.setAttribute('aria-label','Cambiar perfil. Los cambios se firman como '+people[acting]);
  setPerspective(acting);
 }
 badge.onclick=async()=>{
  if(busy)return;
  if(editing){status.textContent='Guardá o cancelá la ficha antes de cambiar de perfil.';view='info';showView();return}
  acting=await identify(profile.slot,true);
  showIdentity();badge.focus();
 };
 perspective.onchange=()=>setPerspective(perspective.value);
 showIdentity();
 rebuildMonths();
 const statementDialog=find('statements');
 const statementStatus=find('statement-status');
 const pdfExists=(state,digest,except)=>{
  const active=id=>id!==except&&!state.archivedStatements?.[id];
  return Object.entries(state.originalDigests||{}).some(([id,hash])=>active(id)&&hash===digest)||
   Object.entries(state.imports||{}).some(([id,batch])=>active(id)&&!batch.manual&&(batch.digest||id)===digest);
 };
 const previewMonths=except=>mergeMonths(original,imports,except?{...archived,[except]:true}:archived);
 const statementDate=statement=>statement.close.split('-').reverse().join('/');
 const entryOptions={
  money,getActor:()=>people[acting],getMonth:()=>select.value,getMonths:previewMonths,
  alreadySaved:(digest,except)=>pdfExists(lastState,digest,except),
  async commit(digest,batch,replaces){
   if(busy||!data)throw Error('busy');
   const key=batch.close.slice(0,7);
   const id=batch.manual?digest:crypto.randomUUID();
   const expected=previewMonths(replaces)[key];
   busy=true;
   try{
    await update(all=>{
     const removed=all.archivedStatements||{};
     if(replaces&&removed[replaces])throw Error('stale');
     if(!batch.manual&&pdfExists(all,digest,replaces))throw Error('duplicate');
     const excluded=replaces?{...removed,[replaces]:true}:removed;
     const before=mergeMonths(original,all.imports,excluded)[key];
     if((before?.hist&&!batch.manual)||before?.rows.length!==expected?.rows.length||
       before?.charges.length!==expected?.charges.length||
       before?.rows.some((row,i)=>row.id!==expected.rows[i].id))throw Error('stale');
     all.imports={...all.imports,[id]:{...batch,author:acting,...(!batch.manual?{digest}:{})}};
     if(batch.manual){
      const r=batch.items[0];
      return {title:'Gasto manual · '+r.name+' · '+statementDate(batch),icon:symbol(r.cat),
       details:[[r.cat+' · '+paymentLabel(r),'Sin registrar',money(r.v,r.cur)+' · '+ownerLabels[r.owner]]]};
     }
     if(replaces)all.archivedStatements={...removed,[replaces]:{replacedBy:id}};
     const action=replaces?'Reemplazo de resumen':'Importación de PDF';
     return {title:action+' · '+(batch.bank?batch.bank+' · ':'')+statementDate(batch),icon:'receipt',
      details:[['Movimientos agregados','0',String(batch.items.length)]]};
    });
    select.value=key;view='cards';card=batch.manual?'manual':'all';
    data=months[key];
    owners=lastState[key]||{};
    filter.value='';
    status.textContent=(replaces?'Resumen reemplazado':batch.manual?'Gasto guardado':batch.items.length+' movimientos guardados')+' en '+data.label+'.';
   }finally{busy=false;renderMonth()}
  }
 };
 const startImport=setupImport(entryOptions);
 setupManual(entryOptions);

 async function changeStatement(statement,restore){
  if(busy)return;
  if(!restore&&!window.confirm('¿Quitar '+statement.bank+' del '+statementDate(statement)+' de los gastos del mes? Podés restaurarlo desde esta pantalla.'))return;
  busy=true;
  statementStatus.textContent='Guardando…';
  try{
   await update(all=>{
    const removed={...all.archivedStatements};
    if(restore){
     if(!removed[statement.id]||removed[statement.id].replacedBy)throw Error('stale');
     const current=mergeMonths(original,all.imports,removed)[statement.close.slice(0,7)];
     if(statement.items.some(row=>duplicate(row,current)))throw Error('overlap');
     delete removed[statement.id];
    }else{
     if(removed[statement.id])throw Error('stale');
     removed[statement.id]={};
    }
    all.archivedStatements=removed;
    return {title:statement.bank+' · '+statementDate(statement),icon:'receipt',
     details:[['Resumen',restore?'Quitado':'Activo',restore?'Restaurado':'Quitado']]};
   });
   statementStatus.textContent=restore?'Resumen restaurado.':'Resumen quitado de los gastos.';
  }catch(error){
   statementStatus.textContent=error.message==='overlap'?'Hay movimientos similares en un resumen activo. Revisalo antes de restaurar.':'No se pudo guardar. Cerrá y volvé a abrir la lista para actualizarla.';
  }finally{busy=false;renderMonth();renderStatements()}
 }

 function renderStatements(){
  const list=find('statement-list');
  list.replaceChildren();
  const statements=statementsFor(original,imports,select.value);
  if(!statements.length)list.append(node('p','empty','Todavía no hay resúmenes en este mes.'));
  for(const statement of statements){
   const removed=archived[statement.id];
   const row=node('div','statement-entry');
   const summary=node('div');
   const holders=[...new Set(statement.items.map(row=>row.holder).filter(Boolean))];
   summary.append(node('strong','',statement.bank||'Resumen de tarjeta'),
    node('span','meta',[statementDate(statement),statement.items.length+' movimientos',...holders,
     removed?.replacedBy?'Reemplazado':removed?'Quitado':'Activo'].join(' · ')));
   row.append(summary);
   const button=(label,action)=>{
    const btn=node('button','',label);
    btn.onclick=()=>{if(!busy)action()};
    row.append(btn);
   };
   if(!removed){
    button('Reemplazar PDF',()=>{
     statementDialog.close();
     startImport({...statement,bank:statement.bank||'Tarjeta',owners:lastState[select.value]||{}});
    });
    button('Quitar',()=>changeStatement(statement,false));
   }else if(!removed.replacedBy){
    button('Restaurar',()=>changeStatement(statement,true));
   }
   list.append(row);
  }
 }
 find('manage-statements').onclick=()=>{
  if(!data||busy)return;
  statementStatus.textContent='';
  renderStatements();
  statementDialog.showModal();
 };
 find('close-statements').onclick=()=>{if(!busy)statementDialog.close()};
 statementDialog.oncancel=event=>{if(busy)event.preventDefault()};
 await choose(true);
 select.disabled=false;
 async function refresh(){
  if(document.hidden||busy||!data)return;
  const current=++req;
  try{
   const updates=await vault.read('changes/payload');
   if(current!==req||busy)return;
   applyChanges(updates);
   renderMonth();
  }catch{status.textContent='No se pudo actualizar el reparto. Revisá tu conexión.'}
 }
 document.addEventListener('visibilitychange',refresh);
}
