import test from 'node:test';
import assert from 'node:assert/strict';
import {parseLines,cents,duplicate,mergeMonths,pageLines,statementsFor,carryReparto,calendarMonths,houseDate,pendingDebts} from './src/statement.mjs';

const parse=(...lines)=>parseLines(lines.map(text=>({text,page:1})));
test('El cierre actual define el mes y cada subtotal identifica al titular sin sumarse',()=>{
 const {close,entries}=parse('Cierre anterior 29/10/26','Cierre actual: 26/11/26','Próximo cierre 28/12/26',
  '01/11/26 SALDO ANTERIOR 150.000,00','02/11/26 SU PAGO EN PESOS 150.000,00-',
  '03/11/26 000123 * COTO 1.500,00','Tarjeta 1111 Total consumos de Guido 1.500,00',
  'Tarjeta 1111 Total consumos de Guido 1.500,00','09/11/26 234566 NETFLIX USD 10,30',
  'Tarjeta 2222 Total consumos de María 10,30','26/11/26 IVA 21% 320,00',
  '26/11/26 INTERESES DE FINANCIACION 99,00','26/11/26 TOTAL A PAGAR 1.919,00');
 assert.equal(close,'2026-11-26');
 assert.deepEqual(entries.map(r=>[r.kind,r.v,r.cur,r.holder]),[
  ['expense',150000,'ARS','Guido'],['expense',1030,'USD','María'],['tax',32000,'ARS',''],['interest',9900,'ARS','']
 ]);
});
test('Fechas abreviadas, cuotas y devoluciones con signo al final',()=>{
 const {entries}=parse('CIERRE 26 Nov 26','26 Octubre 17 123456 * KIOSCO C.03/06 4.999,99','18 654321 * DEVOLUCION 1.230,00-');
 assert.deepEqual(entries.map(r=>[r.date,r.name,r.v]),[['17/10','KIOSCO C.03/06',499999],['18/10','DEVOLUCION',-123000]]);
 assert.equal(cents('(1.200,50)'),-120050);
 assert.ok(Number.isNaN(cents('1,2,3')));
});
test('Reconoce la columna de dólares aunque no haya símbolo',()=>{
 const t=(str,x,y)=>({str,width:35,transform:[1,0,0,1,x,y]});
 const lines=pageLines([t('PESOS',380,500),t('DÓLARES',480,500),t('25/11/26',10,400),t('LOCAL',80,401),t('1.200,00',380,400),t('26/11/26',10,380),t('EXTERIOR',80,380),t('45,90',490,380)],1);
 assert.deepEqual(parseLines(lines).entries.map(r=>r.cur),['ARS','USD']);
});
test('Importar suma consumos e impuestos una vez sin alterar la base',()=>{
 const m={rows:[],charges:[],taxId:'base',close:'25/11/2026'};
 const base={'2026-11':m};
 const items=parse('10/11/26 Comercio 1.200,00','26/11/26 IVA 23,00').entries;
 const imports={one:{items,close:'2026-11-26'}};
 const month=mergeMonths(base,imports)['2026-11'];
 assert.equal(month.rows.length,1);assert.equal(month.charges.length,1);
 assert.equal(month.taxId,'base');assert.equal(m.rows.length,0);
 assert.ok(duplicate(items[0],month));
 assert.ok(!duplicate({...items[0],cur:'USD'},month));
});

test('Visa con cierre en otra línea, pago mínimo y cargos repetidos en el detalle',()=>{
 const lines=['IIBB PERCEP-CABA 2% 20,00','IIBB PERCEP-CABA 2% 30,00','IVA RG 4240 21% 40,00','INTERESES FINANCIACION $ 12,00'];
 const {close,entries}=parse('CIERRE ACTUAL VENCIMIENTO ACTUAL SALDO ACTUAL $ PAGO MÍNIMO $',
  '26-Nov-26 09-Dic-26 2.000,00 250,00',...lines,'FECHA DESCRIPCIÓN NRO. CUPÓN PESOS DÓLARES',
  '10-Nov-26 COMERCIO 123456 800,00','FECHA DESCRIPCIÓN PESOS DÓLARES',...lines.map(line=>'26-Nov-26 '+line));
 assert.equal(close,'2026-11-26');
 assert.deepEqual(entries.map(r=>[r.name,r.v]),[['COMERCIO',80000],['Percepciones IIBB',5000],['IVA RG 4240',4000],['INTERESES FINANCIACION',1200]]);
});


test('Reemplazar el Visa original deja los gastos manuales y los otros resúmenes',()=>{
 const month='2026-11';
 const expense={id:'card-1',date:'12/11',holder:'Guido',cur:'ARS',v:5000,name:'Compra',cat:'Casa',owner:'shared'};
 const original={[month]:{label:'Noviembre 2026',close:'26/11/2026',rows:[expense],charges:[{kind:'tax',cur:'ARS',v:150,name:'IVA'}]}};
 const imports={
  manual:{manual:true,close:'2026-11-14',items:[{id:'manual',kind:'expense',v:100}]},
  master:{bank:'Mastercard',close:'2026-11-25',items:[{id:'master',kind:'expense',v:200}]},
  replacement:{bank:'Visa',close:'2026-11-27',items:[{id:'new',kind:'expense',v:5000}]}
 };
 const archive={['original:'+month]:{replacedBy:'replacement'}};
 const visible=mergeMonths(original,imports,archive)[month];
 assert.deepEqual(visible.rows.map(r=>r.id),['manual','master','new']);
 assert.deepEqual(visible.charges,[]);
 assert.equal(original[month].rows[0],expense);
 assert.equal(statementsFor(original,imports,month).length,3);
 assert.equal(mergeMonths(original,imports,{...archive,master:{}})[month].rows.length,2);
 assert.equal(mergeMonths(original,imports,archive)[month].rows.length,3);
 const incoming={...expense,id:'new',kind:'expense',cat:'Por identificar'};
 assert.equal(carryReparto([incoming],[expense],{'card-1':'guido'})[0].owner,'guido');
 assert.equal(carryReparto([incoming,incoming],[expense],{})[0].cat,'Por identificar');
});


test('El calendario ofrece el mes actual y el siguiente incluso al cambiar de año',()=>{
 const today=houseDate(new Date('2027-01-01T02:50:00Z'));
 assert.equal(today,'2026-12-31');
 const december={rows:[{id:'existing'}],charges:[],label:'Diciembre 2026'};
 const months=calendarMonths({'2026-12':december},today);
 assert.equal(months['2026-12'],december);
 assert.equal(months['2027-01'].label,'Enero 2027');
 assert.equal(months['2027-01'].rows.length,0);
});

test('Las deudas siguen pendientes sin agregar movimientos a los meses siguientes',()=>{
 const entry=(id,close,props={})=>({close,manual:true,items:[{id,kind:'expense',v:100,cur:'ARS',creditor:'Ejemplo',...props}]});
 const imports={
  next:entry('next','2027-01-01'),
  paid:entry('paid','2026-10-01',{paid:true}),
  old:entry('old','2026-11-12',{cur:'USD'}),
  regular:entry('regular','2026-11-15',{creditor:''})
 };
 const months=calendarMonths(mergeMonths({},imports),'2026-12-13');
 const before=structuredClone(months);
 assert.deepEqual(pendingDebts(months,'2026-10'),[]);
 assert.deepEqual(pendingDebts(months,'2026-11').map(r=>r.id),['old']);
 assert.deepEqual(pendingDebts(months,'2026-12').map(r=>[r.id,r.monthKey,r.cur]),[['old','2026-11','USD']]);
 assert.deepEqual(pendingDebts(months,'2027-01').map(r=>r.id),['old','next']);
 assert.deepEqual(months,before);
 assert.deepEqual(months['2026-12'].rows,[]);
 assert.equal(months['2027-01'].rows.length,1);
});

test('Pagar y reabrir la deuda conserva un solo gasto en su mes original',()=>{
 const item={kind:'expense',id:'original',v:2500,cur:'ARS',creditor:'Ejemplo'};
 const imports={original:{close:'2026-11-04',manual:true,items:[item]}};
 for(const paid of [false,true,false]){
  item.paid=paid;
  const months=calendarMonths(mergeMonths({},imports),'2026-12-13');
  for(const key of ['2026-11','2026-12','2027-01']){
   assert.equal(pendingDebts(months,key).length,paid?0:1);
   assert.equal(months[key].rows.reduce((total,r)=>total+r.v,0),key==='2026-11'?2500:0);
  }
 }
});

test('El detalle reemplaza al Excel sin borrar la referencia ni duplicar cargos o manuales',()=>{
 const key='2026-07';
 const excel={hist:true,rows:[{v:300}],charges:[{name:'Ajuste',v:50}]};
 const base={[key]:excel};
 const imports={
  first:{close:'2026-07-02',items:[{kind:'expense',v:100},{kind:'tax',v:10}]},
  second:{close:'2026-07-30',items:[{kind:'expense',v:200},{kind:'tax',v:20}]},
  manual:{manual:true,close:'2026-07-01',items:[{kind:'expense',v:400}]}
 };
 const archive={['excel:'+key]:{}};
 const month=mergeMonths(base,imports,archive)[key];
 assert.equal(month.reference,excel);
 assert.equal(month.taxId,key+'-tax');
 assert.deepEqual(month.rows.map(r=>r.v),[100,200,400]);
 assert.deepEqual(month.charges.map(r=>r.v),[10,20]);
 assert.deepEqual(mergeMonths(base,imports,{...archive,first:{}})[key].rows.map(r=>r.v),[200,400]);
 assert.equal(mergeMonths(base)[key],excel);
 assert.deepEqual(mergeMonths(base,{},archive)[key].rows,[]);
});

test('Visa separa textos del margen y omite la conversión del saldo previo',()=>{
 const parts=(...words)=>words.map((str,i)=>({str,width:10,transform:[1,0,0,1,i*40,5]}));
 const lines=[
  {text:'02-Ene-26 TRANSFERENCIA DEUDA 2,00 TC100,000 200,00 -2,00'},
  {text:'FECHA DESCRIPCIÓN NRO. CUPÓN PESOS DÓLARES'},
  ...pageLines(parts('ËabcÌ','03-Ene-26','KIOSCO','123456','80,00'),1),
  ...pageLines(parts('05-Ene-26','PROPINA','000000','12,00','Banco BBVA Argentina S.A.'),1),
  {text:'TOTAL CONSUMOS DE MARIA 92,00'}
 ];
 assert.deepEqual(parseLines(lines).entries.map(r=>[r.name,r.v,r.holder]),[['KIOSCO',8000,'María'],['PROPINA',1200,'María']]);
});
