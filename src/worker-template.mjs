/* Config and resources assembled by build.py. */
const owners = new Set(['shared','guido','maria']);
const safeHeaders={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Content-Security-Policy':"default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'self' https://chatgpt.com; form-action 'self'"};
const send=(body,ct,status=200)=>new Response(body,{status,headers:{...safeHeaders,'Content-Type':ct}});
const json=(body,status)=>send(JSON.stringify(body),'application/json; charset=utf-8',status);
const has=(dict,k)=>typeof k==='string'&&Object.hasOwn(dict,k);
export default {async fetch(req,env){
 const u=new URL(req.url),p=u.pathname;
 if(!req.headers.get('oai-authenticated-user-id'))return json({error:'Sesión requerida'},401);
 const email=(req.headers.get('oai-authenticated-user-email')||'').trim().toLowerCase();
 if(!email)return json({error:'Correo requerido'},403);
 const person=email===env.EDITOR_EMAIL?'guido':email===env.VIEWER_EMAIL?'maria':null;
 if(!person)return json({error:'Entrá con un correo habilitado'},403);
 const canEdit=person==='guido';

 try{
 if(req.method==='GET'&&p==='/')return send(HTML,'text/html; charset=utf-8');
 if(req.method==='GET'&&p==='/style.css')return send(CSS,'text/css; charset=utf-8');
 if(req.method==='GET'&&p==='/app.js')return send(JS,'text/javascript; charset=utf-8');
 if(req.method==='GET'&&p==='/api/session')return json({person,canEdit});
 if(req.method==='GET'&&p==='/api/months')return json(Object.fromEntries(Object.entries(DATA).map(([k,o])=>[k,o.label])));
 if(req.method==='GET'&&p==='/api/month'){
  const m=u.searchParams.get('m');if(!has(DATA,m))return json({error:'Mes desconocido'},404);
  const list=await env.EXPENSES.list({prefix:'owner/'+m+'/',include:['customMetadata']});
  const saved=Object.fromEntries(list.objects.filter(x=>owners.has(x.customMetadata?.owner)).map(x=>[x.key.split('/').at(-1),x.customMetadata.owner]));
  return json({month:DATA[m],owners:saved});
 }
 if(req.method==='POST'&&p==='/api/owner'){
  if(!canEdit)return json({error:'Solo el propietario puede editar el reparto'},403);
  if(req.headers.get('origin')!==u.origin||!(req.headers.get('content-type')||'').startsWith('application/json'))return json({error:'Origen no permitido'},403);
  const body=await req.text();if(body.length>500)return json({error:'Entrada demasiado larga'},413);
  let args;try{args=JSON.parse(body)}catch{return json({error:'Entrada inválida'},400)}
  const {month,id,owner}=args??{};
  if(!has(DATA,month)||!owners.has(owner)||!(DATA[month].rows.some(x=>x.id===id&&!x.pair)||(typeof id==='string'&&DATA[month].taxId===id&&DATA[month].charges.some(x=>x.kind==='tax'))))return json({error:'Gasto inválido'},400);
  await env.EXPENSES.put('owner/'+month+'/'+id,'',{customMetadata:{owner}});return json({ok:true});
 }
 return json({error:'No encontrado'},404);
 }catch{return json({error:'No se pudieron leer o guardar los cambios'},503)}
}};
