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
import {openVault} from './vault.mjs';

const form=find('access');
form.addEventListener('submit',async event=>{
 event.preventDefault();
 const button=form.querySelector('button');
 button.disabled=true;
 button.textContent='Abriendo…';
 try{
  const vault=await openVault(find('code').value.trim());
  const months=await vault.read('summary');
  find('code').value='';
  find('login').hidden=true;
  find('panel').hidden=false;
  vault.read('portrait').then(blob=>{
   find('portrait').src=URL.createObjectURL(blob);
   find('memory').hidden=false;
  }).catch(()=>{ /* La foto es opcional para consultar gastos. */ });
  await boot(vault,months);
 }catch{
  find('error').textContent='No se pudo entrar. Revisá la clave y tu conexión.';
 }finally{button.disabled=false;button.textContent='Entrar a casa'}
});
async function boot(vault,months){
 const select=find('month'),status=find('status'),filter=find('filter');
 const profile=vault.profile;
 let records={}, editing=null;
 let data=null, owners={}, busy=false, req=0, view='summary', card='guido';
 const setPressed=(id,active)=>find(id).setAttribute('aria-pressed',String(active));
 const showView=()=>{
  const showingCards=view==='cards';
  find('info-pane').hidden=view!=='info';
  find('summary-pane').hidden=view!=='summary';
  find('metrics').hidden=find('summary-note').hidden=find('source').hidden=select.parentElement.hidden=view==='info';
  document.querySelector('.intro h1').textContent=view==='info'?'Casa y autos':'Gastos del mes';
  setPressed('nav-info',view==='info');
  if(view==='info'&&!editing&&data)renderInfo();
  find('cards-pane').hidden=!showingCards;
  setPressed('nav-summary',view==='summary');setPressed('nav-cards',showingCards);
  if(!showingCards||!data){find('rows').replaceChildren();return;}
  const holder=card==='guido'?'Guido':'María';
  find('card-switcher').hidden=!!data.hist;
  find('card-total').hidden=!!data.hist;
  setPressed('card-guido',card==='guido');setPressed('card-maria',card==='maria');
  if(data.hist){
   find('rows-title').textContent='Conceptos del Excel';
   find('row-hint').textContent='Este mes no tiene detalle por tarjeta. Podés ajustar el reparto por concepto.';
  }else{
   find('rows-title').textContent='Tarjeta de '+holder;
   find('row-hint').textContent=profile.canEdit?'Solo los consumos de esta tarjeta. El reparto se ajusta por gasto.':'Solo los consumos de esta tarjeta y cómo están repartidos.';
   const sums={ARS:0,USD:0};for(const r of data.rows){if(r.holder===holder)sums[r.cur]+=r.v;}
   find('card-total').textContent='Consumos de la tarjeta: '+money(sums.ARS,'ARS')+(sums.USD?' + '+money(sums.USD,'USD'):'');
  }
  showRows();
 };
 const saveOwner=async(month,id,owner)=>{
  const all=await vault.read('changes/payload');
  all[month]={...all[month],[id]:owner};
  await vault.save(all);
  owners={...all[month]};
 };
 const fmtPair=(C,key)=>[money(C.ARS[key],'ARS'),C.USD[key]!==0?money(C.USD[key],'USD'):''].filter(Boolean);
 const cards=()=>{
  const {C,groups}=calc([...data.rows,...taxRows(data)],owners);
  const self=profile.person, other=self==='guido'?'maria':'guido', otherName=other==='maria'?'María':'Guido';
  const items=[['Tu parte del mes',self,'Incluye tu mitad de lo compartido y tus gastos personales.'],['Parte de '+otherName,other,'La parte asignada a la otra persona.'],['Total del mes','total','Suma de los importes asignados a los dos.'],['Compartidos','shared','Importe total, antes de dividirlo.']];
  find('metrics').replaceChildren(...items.map(([label,key,note],i)=>{const d=node('div','metric'+(i===0?' metric-you':''));d.append(node('span','',label),...fmtPair(C,key).map(v=>node('b','',v)),node('small','',note));return d}));
  find('summary-note').textContent=data.hist?'Este reparto se calcula con lo anotado en el Excel. No indica cuánto quedó pendiente de pagar.':'Tu parte es el reparto de los gastos del cierre. No resta pagos ni indica una transferencia pendiente.';
  find('groups').replaceChildren(...[...groups.entries()].sort((a,b)=>b[1].ARS-a[1].ARS||b[1].USD-a[1].USD).map(([label,a])=>{const d=node('div','group');d.append(node('span','',label),node('strong','amount',[a.ARS?money(a.ARS,'ARS'):'',a.USD?money(a.USD,'USD'):''].filter(Boolean).join(' + ')||money(0,'ARS')));return d}));
 };
 const bank=()=>{
  const box=find('bank');box.replaceChildren();
  if(data.hist){box.append(node('h2','','Ajustes fuera del reparto'),node('p','','Splitwise queda separado. El total histórico de María tal como aparecía en el Excel fue '+money(data.recorded,'ARS')+'.'));
   for(const r of data.charges)appendCharge(box,r);return;
  }
  const taxes=taxRows(data), other=data.charges.filter(r=>r.kind!=='tax');
  if(taxes.length){
   const total=taxes.reduce((a,r)=>(a[r.cur]=(a[r.cur]||0)+r.v,a),{});
   box.append(node('h2','','Impuestos'),node('p','','Un solo reparto para todos los impuestos de este cierre, incluido el IVA. Se aplica a los totales del mes.'));
   const line=node('div','group tax-control'), label=node('label','','Reparto de todos los impuestos'), dd=node('select');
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
  if(other.length){const extra=node('section','extra-charges');extra.append(node('h2','','Intereses y otros cargos'),node('p','','Se muestran aparte y no se suman al reparto de impuestos.'));for(const r of other)appendCharge(extra,r);box.append(extra);}
  if(!taxes.length&&!other.length)box.append(node('h2','','Cargos del banco'),node('p','','No hay cargos en este cierre.'));
 };
 function appendCharge(box,r){const line=node('div','group');line.append(node('span','',r.name),node('strong','amount',money(r.v,r.cur)));box.append(line);}
 const showRows=()=>{
  const q=filter.value.trim().toLocaleLowerCase('es-AR'),list=find('rows');list.replaceChildren();
  for(const r of data.rows){
   if(!data.hist&&r.holder!==(card==='guido'?'Guido':'María'))continue;
   if(q&&![r.name,r.cat,r.holder,r.review||''].join(' ').toLocaleLowerCase('es-AR').includes(q))continue;
   const row=node('div','row'),left=node('div'),dd=node('select');
   left.append(node('strong','',r.name),node('span','meta',[r.date,r.holder,r.cat].filter(Boolean).join(' · ')));
   if(r.review)left.append(node('span','meta warn',r.review));
   if(r.pair)left.append(node('span','meta','Sigue la asignación de la compra original.'));
   else if(r.linked)left.append(node('span','meta','También cambia la devolución asociada.'));
   dd.setAttribute('aria-label','Reparto de '+r.name+(r.date?' del '+r.date:''));
   for(const [value,label] of Object.entries(ownerLabels)){const o=node('option','',label);o.value=value;dd.append(o)}
   const id=r.pair||r.id; dd.value=owners[id]||r.owner;dd.disabled=!!r.pair||busy;
   dd.addEventListener('change',async()=>{if(busy){dd.value=owners[id]||r.owner;return}const key=select.value,v=dd.value,old=owners[id];busy=true;for(const input of list.querySelectorAll('select'))input.disabled=true;select.disabled=true;owners[id]=v;cards();status.textContent='Guardando reparto…';
     try{await saveOwner(key,id,v);status.textContent='Reparto guardado.'}
     catch{if(old)owners[id]=old;else delete owners[id];cards();status.textContent='No se guardó el cambio. Probá de nuevo.'}
     finally{busy=false;select.disabled=false;showView();}
   });row.append(left,node('strong','amount',money(r.v,r.cur)),profile.canEdit?dd:node('span','allocation',ownerLabels[dd.value]));list.append(row);
  }
  if(!list.childElementCount)list.append(node('p','empty','No hay movimientos que coincidan.'));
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
   head.append(node('h2','',title));
   const action=(text,fn)=>{
    const b=node('button','',text);b.type='button';b.onclick=fn;b.disabled=busy;head.append(b);
   };
   if(profile.canEdit&&!editing)action('Editar',()=>{editing=id;renderInfo()});
   if(active)action('Cancelar',()=>{editing=null;renderInfo()});
   box.append(head);
   for(const [key,label] of Object.entries({...fields,notes:'Notas'})){
    const line=node(active?'label':'div','detail'), value=values[key]||'';
    line.append(node('span','',label));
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
      const latest=await vault.read('changes/payload');
      latest.records={...latest.records,[id]:draft};
      await vault.save(latest);records=latest.records;editing=null;
      status.textContent='Ficha guardada.';
     }catch{message.textContent='No se guardó. Revisá la conexión y volvé a intentar.'}
     finally{busy=false;if(!editing)renderInfo();else box.querySelectorAll('button,input,textarea').forEach(el=>el.disabled=false)}
    };
   }else{
    box.append(node('h3','','Últimos gastos registrados'));
    for(const name of expenses){
     const month=Object.values(months).reverse().find(m=>m.rows.some(r=>r.name===name));
     if(!month)continue;
     const r=month.rows.find(row=>row.name===name);
     const line=node('div','detail');
     line.append(node('span','',name+' · '+month.label),node('strong','',money(r.v,r.cur)));
     box.append(line);
    }
   }
   container.append(box);
  }
 };
 const choose=async key=>{
  const initial=++req;status.textContent='Cargando mes…';data=null;filter.value='';find('metrics').replaceChildren();find('summary-note').textContent='';find('groups').replaceChildren();find('rows').replaceChildren();find('bank').replaceChildren();find('card-total').hidden=true;find('card-switcher').hidden=true;find('rows-title').textContent='Movimientos';find('row-hint').textContent='';
  try{const changes=await vault.read('changes/payload');if(initial!==req)return;records=changes.records||{};data=months[key];owners=changes[key]||{};status.textContent='';find('source').textContent=data.hist?'Historial del Excel. Los importes antiguos están agrupados por concepto.':'Resumen de tarjeta · cierre '+data.close;cards();bank();showView();}
  catch{if(initial===req)status.textContent='No se pudo abrir el mes. Cambiá de mes o recargá.'}
 };
 for(const name of ['summary','cards','info'])find('nav-'+name).addEventListener('click',()=>{if(busy)return;view=name;status.textContent='';filter.value='';showView()});
 for(const name of ['guido','maria'])find('card-'+name).addEventListener('click',()=>{card=name;filter.value='';showView()});
 select.addEventListener('change',()=>choose(select.value));filter.addEventListener('input',()=>{if(data&&view==='cards')showRows()});select.disabled=true;showView();
 card=profile.person;
 find('profile-name').textContent=profile.canEdit?'Guido':'María · Lectura';
 for(const [id,month] of Object.entries(months).reverse()){
  const option=node('option','',month.label);
  option.value=id;
  select.append(option);
 }
 select.disabled=false;
 await choose(select.value);
 document.addEventListener('visibilitychange',async()=>{
  if(document.hidden||busy||!data)return;
  const current=req;
  try{
   const updates=await vault.read('changes/payload');
   if(current!==req||busy)return;
   records=updates.records||{};
   owners=updates[select.value]||{};
   cards();bank();showView();
  }catch{status.textContent='No se pudo actualizar el reparto. Revisá tu conexión.'}
 });
}
