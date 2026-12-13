import {parseLines,pageLines,cents,duplicate} from './statement.mjs';
import {icon} from './icons.mjs';

async function extract(file){
 if(file.size>25*1024*1024)throw Error('El PDF supera los 25 MB. Elegí un resumen más chico.');
 const pdf=await import('./pdf.min.mjs');
 pdf.GlobalWorkerOptions.workerSrc=new URL('./pdf.worker.min.mjs',import.meta.url).href;
 const data=await file.arrayBuffer();
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('');
 const task=pdf.getDocument({data,isEvalSupported:false,useSystemFonts:true,disableFontFace:true});
 try{
  const doc=await task.promise, lines=[], blank=[];
  if(doc.numPages>80)throw Error('Elegí un resumen de hasta 80 páginas.');
  for(let n=1;n<=doc.numPages;n++){
   const page=await doc.getPage(n);
   const items=pageLines((await page.getTextContent()).items,n);
   if(!items.length)blank.push(n);
   lines.push(...items);
   page.cleanup();
  }
  return {...parseLines(lines),digest,blank};
 }finally{await task.destroy()}
}
const el=(tag,text,cls)=>{
 const n=document.createElement(tag);
 if(text)n.textContent=text;
 if(cls)n.className=cls;
 return n;
};
const field=(title,value,options)=>{
 const n=el(options?'select':'input');
 n.setAttribute('aria-label',title);
 if(options)for(const item of options){
  const [key,label]=Array.isArray(item)?item:[item,item];
  n.add(new Option(label,key));
 }
 n.value=value;
 return n;
};
const holders=[['','Elegir titular'],'Guido','María'];
const types=[['expense','Consumo'],['tax','Impuesto'],['interest','Interés / cargo']];
const labels=[['shared','Compartido'],['guido','Solo Guido'],['maria','Solo María']];
const categories=['Por identificar','Compras y regalos','Comidas y supermercado','Auto y transporte','Seguros de auto','Servicios digitales','Ocio y alojamiento','Internet y telefonía','Alarma','Salud','Casa','Otros'];
const $=id=>document.getElementById(id);
export function setupImport({getMonths,alreadySaved,commit,money}){
 const dialog=$('review'),upload=$('pdf-file'),close=$('closing'),rows=$('drafts'),message=$('pdf-message');
 const save=$('confirm-pdf'),summary=$('import-total'),extra=$('import-extra');
 const open=$('open-pdf');
 open.prepend(icon('receipt'));
 let draft=[],digest='',reading=false,saving=false;
 open.onclick=()=>{dialog.showModal()};
 dialog.oncancel=e=>{if(saving||reading)e.preventDefault()};
 $('dismiss').onclick=()=>{if(!saving&&!reading)dialog.close()};
 function reset(){
  draft=[];digest='';rows.replaceChildren();extra.replaceChildren();close.value='';
  $('bulk').value='';$('preview').hidden=true;message.textContent='';summary.textContent='';save.disabled=true;
 }
 dialog.onclose=()=>{reset();upload.value=''};
 function add(item={}){
  const wrap=el('div',null,'draft');
  const check=field('Incluir','');check.type='checkbox';
  const date=field('Fecha DD/MM',item.date||'');date.placeholder='DD/MM';
  const name=field('Comercio o concepto',item.name||'');name.placeholder='Comercio o concepto';
  const amount=field('Importe',item.v?(item.v/100).toFixed(2).replace('.',','):'');amount.inputMode='decimal';amount.placeholder='0,00';
  const cur=field('Moneda',item.cur||'ARS',['ARS','USD']);
  const kind=field('Tipo',item.kind||'expense',types);
  const holder=field('Titular',item.holder||$('bulk').value,holders);
  const cat=field('Categoría',item.cat||categories[0],categories);
  const owner=field('Reparto','shared',labels);
  const hint=el('small');
  const get=()=>({name:name.value.trim(),date:date.value.trim(),v:cents(amount.value),cur:cur.value,kind:kind.value,
   holder:holder.value,cat:cat.value,owner:owner.value});
  const row={get,check,wrap,refresh:(month,seen)=>{
   const r=get(),expense=r.kind==='expense';
   for(const n of [holder,cat,owner])n.hidden=!expense;
   const key=JSON.stringify([r.date,r.name.toLowerCase(),r.v,r.cur,r.holder,r.kind]);
   const repeated=duplicate(r,month)||seen.has(key);
   seen.add(key);
   if(!row.manual)check.checked=!repeated;
   const validDate=/^(0[1-9]|[12]\d|3[01])\/(0[1-9]|1[012])$/.test(r.date)&&Number(r.date.slice(0,2))<=new Date(2000,Number(r.date.slice(3)),0).getDate();
   const warn=!r.name?'Falta el concepto':!r.v?'Revisá el importe':expense&&!r.holder?'Falta el titular':(expense||r.date)&&!validDate?'Fecha DD/MM':'';
   hint.textContent=[item.page?'Pág. '+item.page:'Manual',repeated?'Posible duplicado':'',check.checked?warn:''].filter(Boolean).join(' · ');
   wrap.classList.toggle('skipped',!check.checked);
   return check.checked&&warn;
  }};
  check.addEventListener('input',()=>row.manual=true);
  wrap.append(check,date,name,amount,cur,kind,holder,cat,owner,hint);
  draft.push(row);rows.append(wrap);
 }
 function calculate(){
  const month=getMonths()[close.value.slice(0,7)],seen=new Set();
  let invalid=false,count=0;
  const sums={ARS:0,USD:0};
  for(const row of draft){
   if(row.refresh(month,seen))invalid=true;
   if(row.check.checked){const r=row.get();count++;if(r.v&&r.kind!=='interest')sums[r.cur]+=r.v}
  }
  const blocked=month?.hist?'Ese mes ya tiene totales del Excel. No se puede sumar el detalle sin duplicarlos.':
   !close.value||!close.validity.valid?'Indicá la fecha de cierre.':invalid?'Revisá las filas marcadas antes de guardar.':!count?'Elegí movimientos para importar.':'';
  summary.textContent=blocked||count+' seleccionados · A repartir: '+money(sums.ARS,'ARS')+(sums.USD?' + '+money(sums.USD,'USD'):'');
  save.disabled=Boolean(blocked)||saving;
 }
 rows.oninput=calculate;close.oninput=calculate;
 $('bulk').onchange=()=>{
  for(const row of draft){
   const holder=row.wrap.querySelector('[aria-label="Titular"]');
   if(!holder.value||holder.dataset.bulk){holder.value=$('bulk').value;holder.dataset.bulk='yes'}
   holder.onchange=()=>delete holder.dataset.bulk;
  }
  calculate();
 };
 $('add-row').onclick=()=>{add();calculate();rows.lastElementChild.querySelector('input:nth-child(2)').focus()};
 upload.onchange=async()=>{
  const file=upload.files[0];if(!file)return;
  reset();reading=true;upload.disabled=true;
  message.textContent='Leyendo el resumen en este dispositivo…';
  try{
   const result=await extract(file);
   if(alreadySaved(result.digest)){message.textContent='Este PDF ya se importó. No se agregaron gastos.';return}
   if(!result.entries.length&&!result.unread.length){
    message.textContent='No encontré movimientos con texto legible. Si es un escaneo, usá el PDF original con texto seleccionable.';return;
   }
   digest=result.digest;close.value=result.close;
   message.textContent=result.entries.length+' movimientos detectados. Revisá los importes, las monedas y el cierre con el PDF.'+
    (result.blank.length?' Páginas sin texto: '+result.blank.join(', ')+'.':'');
   if(result.unread.length){
    const details=el('details');
    details.append(el('summary',result.unread.length+' líneas sin interpretar · revisar'));
    for(const line of result.unread)details.append(el('p','Pág. '+line.page+' · '+line.text));
    extra.append(details);
   }
   $('preview').hidden=false;
   for(const item of result.entries)add(item);
   calculate();
  }catch(error){
   message.textContent=error.name==='PasswordException'?'El archivo tiene contraseña. Elegí una copia desbloqueada.':
    error.message.startsWith('Elegí')||error.message.startsWith('El PDF supera')?error.message:'No pude leer el PDF. Probá con el resumen original del banco.';
  }finally{reading=false;upload.disabled=false}
 };
 save.onclick=async()=>{
  if(saving||save.disabled)return;
  const items=draft.filter(r=>r.check.checked).map(r=>({...r.get(),id:crypto.randomUUID()}));
  saving=true;save.disabled=true;upload.disabled=true;$('preview').inert=true;
  summary.textContent='Guardando…';
  try{
   await commit(digest,{close:close.value,items});
   dialog.close();
  }catch(error){
   calculate();
   summary.textContent=error.message==='duplicate'?'Ya se importó este PDF.':error.message==='stale'?'Cambió el mes. Cerrá y volvé a revisar el PDF.':'No se pudo guardar. Revisá la conexión e intentá de nuevo.';
  }finally{saving=false;upload.disabled=false;$('preview').inert=false;if(dialog.open)save.disabled=false}
 };
}
