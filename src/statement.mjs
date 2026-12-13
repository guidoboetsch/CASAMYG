const clean = text => text.normalize('NFD').replace(/\p{M}/gu,'').toUpperCase().replace(/\s+/g,' ').trim();
const months = ['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC'];
const dateRE = /^(\d{1,2})[./\s-]*(\d{1,2}|[a-z]{3,10})(?:[./\s-]*(20\d{2}|\d{2}))?(?!\d)/i;
const pad = n => String(n).padStart(2,'0');
function dateAtStart(text) {
 const m = text.match(dateRE);
 if(!m)return;
 const month = Number(m[2]) || months.indexOf(m[2].toUpperCase().slice(0,3))+1;
 const year = m[3] ? (m[3].length===2?'20':'')+m[3] : '';
 const day = Number(m[1]);
 if(!month||month>12||!day||day>new Date(Number(year||2000),month,0).getDate())return;
 return {date:pad(day)+'/'+pad(month),year,rest:text.slice(m[0].length).trim()};
}
export function cents(value) {
 let text=String(value).trim().replace(/\s/g,'');
 const negative=/^-|-$|^\(.*\)$/.test(text);
 text=text.replace(/^[-+(]|[-)]$/g,'');
 if(!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(text)&&!(/^\d+\.\d{1,2}$/.test(text)))return NaN;
 if(!/^\d+\.\d{1,2}$/.test(text))text=text.replaceAll('.','').replace(',','.');
 const amount=Math.round(Number(text)*100);
 return Number.isSafeInteger(amount)?(negative?-amount:amount):NaN;
}
const skip=/\b(?:SUB\s*TOTAL(?:ES)?|TOTAL(?:ES)?|SALDO(?:S)?|TRANSFERENCIA DEUDA|SU PAGO|PAGO(?:S)? (?:MINIMO|RECIBIDO|EN |DEL |REALIZADO|DE TARJETA)|PAGOS Y CREDITOS|VENCIMIENTO|CIERRE|LIMITE|RESUMEN ANTERIOR|CUOTAS A VENCER|DEBITO AUTOMATICO DEL SALDO)\b/;
const tax=/^(?:IVA\b|IMP(?:UESTO)?\.?\s+(?:DE |A |LEY|SELLOS|PAIS)|PERCEP|IIBB|INGRESOS BRUTOS|SELLOS|RG\s*\d|DB\.?\s*(?:IVA|RG)|RETENCION)/;
const interest=/^(?:INTERES|INT\.?\s+FINANC|CARGO POR FINANC)/;
const amountRE=/(?:^|\s)(?:(USD|U\$S|US\$|ARS|\$)\s*)?([-+(]?\s*(?:\d{1,3}(?:\.\d{3})+|\d+)[,.]\d{2}[-)]?)(?:\s*(USD|U\$S|US\$|ARS|\$))?$/i;
const categories=[
 [/CARREFOUR|COTO\b|JUMBO|SUPERMERCADO|PEDIDOSYA|RAPPI|RESTAUR|CAFETER|DIA ONLINE/,'Comidas y supermercado'],
 [/UBER|CABIFY|YPF|SHELL|AXION|PEAJE|AUTOPISTA|ESTACIONAMIENTO|SUBE\b/,'Auto y transporte'],
 [/NETFLIX|SPOTIFY|OPENAI|GOOGLE ONE|DISNEY|YOUTUBE|ICLOUD/,'Servicios digitales'],
 [/VERISURE/,'Alarma'],[/TELECENTRO|MOVISTAR|PERSONAL FLOW|TELECOM/,'Internet y telefonía'],
 [/HOTEL|AIRBNB|BOOKING/,'Ocio y alojamiento']
];
export function parseLines(lines){
 let close='', holder='', usdX, arsX, ignored=0, lastMonth='', closingPage, coupon=false;
 const entries=[],unread=[];
 for(const line of lines){
  const text=line.text.replace(/\s+/g,' ').trim(), norm=clean(text);
  if(/^CIERRE ACTUAL\s+VENCIMIENTO ACTUAL/.test(norm)){
   closingPage=line.page;
   continue;
  }
  if(closingPage && line.page===closingPage){
   const first=dateAtStart(text);
   if(first?.year && dateAtStart(first.rest)){
    close=first.year+'-'+first.date.slice(3)+'-'+first.date.slice(0,2);
    closingPage=null;
    continue;
   }
  }
  if(!close){
   const hit=norm.match(/(?:^|\s)(?:FECHA (?:DE )?)?CIERRE(?: ACTUAL| DEL RESUMEN)?\s*[:\-]?\s*(\d.+)/);
   if(hit&&!/(PROXIMO|ANTERIOR)$/.test(norm.slice(0,hit.index).trim())){
    const d=dateAtStart(hit[1]);
    if(d?.year)close=d.year+'-'+d.date.slice(3)+'-'+d.date.slice(0,2);
   }
  }
  const who=/\bMARIA\b/.test(norm)?'María':/\bGUIDO\b/.test(norm)?'Guido':'';
  const footer=/TOTAL.*CONSUM|TARJETA.*TOTAL/.test(norm);
  if(footer){
   if(who)for(let i=entries.length-1;i>=0&&!entries[i].boundary;i--)entries[i].holder||=who;
   if(entries.length)entries.at(-1).boundary=true;
   holder='';ignored++;continue;
  }
  if(who&&/TARJETA|TITULAR|ADICIONAL|CONSUMOS DE/.test(norm)&&!/^\d/.test(norm)){holder=who;continue}
  if(/PESOS|ARS\b/.test(norm)&&/DOLARES|USD\b/.test(norm)&&!/\d/.test(norm)){
   coupon=norm.includes("CUPON");
   arsX=line.parts?.find(t=>/PESOS|ARS\b/.test(clean(t.str)))?.x;
   usdX=line.parts?.find(t=>/DOLARES|USD\b/.test(clean(t.str)))?.x;
   continue;
  }
  // Some statements print the year first and omit the month on subsequent lines.
  const short=text.match(/^(\d{1,2})\s+(\d{4,12}\s+.+)$/);
  const named=text.match(/^(\d{2})\s+([a-z]{3,10})\.?\s+(\d{2})\s+(.+)$/i);
  let d=dateAtStart(text);
  if(named&&close&&named[1]===close.slice(2,4)&&named[3]!==named[1]){
   d=dateAtStart(named[3]+' '+named[2]+' '+named[1]+' '+named[4]);
  }else if(short&&lastMonth){
   d=dateAtStart(short[1]+'/'+lastMonth+' '+short[2]);
  }
  if(d)lastMonth=d.date.slice(3);
  const body=(d?.rest??text).replace(/^(?:[A-Z]?\d{4,12}\s+)?(?:K\s+|[*+#º°]+)?\s*/,'').trim();
  const match=body.match(amountRE);
  let title=match?body.slice(0,match.index).trim():body;
  if(coupon)title=title.replace(/\s+\d{6}$/,'');
  const key=clean(title);
  if(skip.test(norm)||/^(?:PAGOS?(?:\s|$)|DEBITO DE PAGO|SU PAGO|PAGO MINIMO)/.test(key)){if(match)ignored++;continue}
  const kind=tax.test(key)?'tax':interest.test(key)?'interest':'expense';
  if(!match||!/[A-Z]/.test(key)||(!d&&kind==='expense')){
   if((d&&body.length>2)||(match&&/[A-Z]/.test(key)))unread.push({text,page:line.page});
   continue;
  }
  const v=cents(match[2]);
  if(!v)continue;
  const code=match[1]||match[3];
  const x=line.parts?.at(-1)?.x;
  const dollar=code?/^U/i.test(code):(/\bUSD\b|U\$S|US\$/.test(key)||usdX>arsX&&x>(usdX+arsX)/2);
  entries.push({name:title,date:d?.date||'',v,cur:dollar?'USD':'ARS',kind,holder,
   cat:categories.find(([re])=>re.test(key))?.[1]||'Por identificar',owner:'shared',page:line.page});
 }
 // Visa prints undated charges in the overview and repeats them in the dated detail.
 const key=r=>JSON.stringify([r.kind,r.name,r.cur,r.v]);
 const dated=new Set(entries.filter(r=>r.date&&r.kind!=='expense').map(key));
 const result=[],groups=new Map();
 for(const r of entries){
  if(!r.date&&dated.has(key(r)))continue;
  if(r.kind!=='expense')r.holder='';
  const group=r.kind==='tax'&&(/^IIBB PERCEP/i.test(r.name)?'Percepciones IIBB':/^IVA RG 4240\b/i.test(r.name)?'IVA RG 4240':'');
  if(!group){result.push(r);continue}
  const id=[group,r.cur,r.date].join('|');
  if(!groups.has(id)){
   const taxRow={...r,name:group,v:0};
   groups.set(id,taxRow);
   result.push(taxRow);
  }
  groups.get(id).v+=r.v;
 }
 return {close,entries:result,ignored,unread};
}

export function pageLines(items,page){
 const rows=[];
 for(const t of items.filter(t=>t.str?.trim()).sort((a,b)=>b.transform[5]-a.transform[5])){
  const x=t.transform[4],y=t.transform[5];
  if(!rows.length||Math.abs(rows.at(-1).y-y)>2.4)rows.push({y,parts:[]});
  rows.at(-1).parts.push({str:t.str,x,width:t.width});
 }
 return rows.map(({parts})=>{
  parts.sort((a,b)=>a.x-b.x);
  // El código de barras y la leyenda vertical de Visa pueden cruzar la fila.
  if(parts.length>1&&/^Ë.*Ì$/.test(parts[0].str)&&dateAtStart(parts[1].str))parts.shift();
  if(parts.length>1&&/^Banco BBVA Argentina/i.test(parts.at(-1).str)&&amountRE.test(parts.at(-2).str))parts.pop();
  let text='';
  parts.forEach((part,i)=>{
   const prev=parts[i-1];
   if(i&&part.x-prev.x-prev.width>0.7)text+=' ';
   text+=part.str;
  });
  return {text,parts,page};
 });
}

export function statementsFor(base,imports,month){
 const original=base[month];
 const statements=[];
 if(original?.close&&!original.hist){
  statements.push({
   id:'original:'+month,bank:month==='2026-11'?'Visa de Guido':'Resumen original',
   close:original.close.split('/').reverse().join('-'),
   items:[...original.rows,...original.charges]
  });
 }
 for(const [id,batch] of Object.entries(imports)){
  if(!batch.manual&&batch.close.startsWith(month))statements.push({...batch,id});
 }
 return statements;
}

const dateInBuenosAires=new Intl.DateTimeFormat('es-AR',{
 timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit'
});
export function houseDate(now=new Date()){
 const parts=dateInBuenosAires.formatToParts(now);
 const part=type=>parts.find(value=>value.type===type).value;
 return [part('year'),part('month'),part('day')].join('-');
}

function emptyMonth(key){
 const label=new Date(key+'-01T12:00:00Z').toLocaleString('es-AR',{
  timeZone:'UTC',month:'long',year:'numeric'
 }).replace(' de ',' ');
 return {label:label[0].toUpperCase()+label.slice(1),taxId:key+'-tax',close:null,rows:[],charges:[]};
}

export function calendarMonths(months,today=houseDate()){
 const current=today.slice(0,7);
 const next=new Date(current+'-01T12:00:00Z');
 next.setUTCMonth(next.getUTCMonth()+1);
 const following=next.toISOString().slice(0,7);
 return {[current]:emptyMonth(current),[following]:emptyMonth(following),...months};
}

// Vista de las deudas abiertas. Los gastos siguen únicamente en su mes de origen.
export function pendingDebts(months,through){
 const pending=[];
 for(const key of Object.keys(months).sort()){
  if(key>through)break;
  for(const row of months[key].rows){
   if(row.creditor&&!row.paid)pending.push({...row,monthKey:key});
  }
 }
 return pending;
}

export function mergeMonths(base,imports={},archived={}){
 const result={...base};
 for(const [key,month] of Object.entries(base)){
  if(month.hist&&archived['excel:'+key]){
   result[key]={...emptyMonth(key),reference:month};
  }else if(archived['original:'+key]&&!month.hist){
   result[key]={...month,close:null,rows:[],charges:[]};
  }
 }
 for(const [id,batch] of Object.entries(imports)){
  const {close,items}=batch, key=close.slice(0,7), previous=result[key];
  const inactive=archived[id];
  const m=result[key]={...(previous||emptyMonth(key)),
   close:previous?.close||(!batch.manual&&!inactive?close.split('-').reverse().join('/'):null),
   rows:[...previous?.rows||[]],charges:[...previous?.charges||[]]};
  if(inactive)continue;
  for(const r of items)(r.kind==='expense'?m.rows:m.charges).push({
   ...r,manual:!!batch.manual,author:batch.author,
   origin:batch.manual?'Manual':(batch.bank||'Tarjeta')+' · cierre '+close.split('-').reverse().join('/')
  });
 }
 return result;
}

export function carryReparto(entries,previous,owners){
 const key=r=>JSON.stringify([r.holder,r.date,r.cur,r.v]);
 const byKey=rows=>Map.groupBy(rows,key);
 const incoming=byKey(entries.filter(r=>r.kind==='expense'));
 const outgoing=byKey(previous.filter(r=>!r.kind||r.kind==='expense'));
 return entries.map(r=>{
  if(r.kind!=='expense')return r;
  const candidates=outgoing.get(key(r))||[];
  if(incoming.get(key(r)).length!==1||candidates.length!==1)return r;
  const [old]=candidates;
  return {...r,cat:old.cat,owner:owners[old.pair||old.id]||old.owner};
 });
}
export function duplicate(row,month){
 if(!month)return false;
 const kind=row.kind||'expense';
 const list=kind==='expense'?month.rows:month.charges;
 return list.some(r=>r.cur===row.cur&&r.v===row.v&&
  (kind==='expense'?r.date===row.date||clean(r.name)===clean(row.name):r.kind===kind));
}
