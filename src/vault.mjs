const db = 'https://casamyg-1495368587-default-rtdb.firebaseio.com';
const bytes = s => new TextEncoder().encode(s);
function binary(data) {
  const bytes=new Uint8Array(data);
  let result='';
  for(let i=0;i<bytes.length;i+=32768)result+=String.fromCharCode(...bytes.subarray(i,i+32768));
  return result;
}
const encode = data => btoa(binary(data)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const decode = s => Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')), c => c.charCodeAt(0));
const hash = async s => encode(await crypto.subtle.digest('SHA-256', bytes(s)));
// Separate the database lookup from the key that decrypts the editor credentials.
export async function deriveAccess(code) {
  const material = await crypto.subtle.importKey('raw',bytes(code),'PBKDF2',false,['deriveBits']);
  const bits = await crypto.subtle.deriveBits({
    name:'PBKDF2',hash:'SHA-256',iterations:1000000,salt:bytes(db+'/editor/v1')
  },material,256);
  const id = await hash('lookup/' + encode(bits));
  const key = await crypto.subtle.importKey('raw',bits,'AES-GCM',false,['encrypt','decrypt']);
  return {id,key};
}

async function unlock(code) {
  const {id,key} = await deriveAccess(code);
  const response = await fetch(db + '/access/' + id + '.json',{cache:'no-store'});
  if (!response.ok) throw Error('Acceso denegado');
  const [iv,ciphertext] = (await response.json()).split(':').map(decode);
  const raw = await crypto.subtle.decrypt({name:'AES-GCM',iv},key,ciphertext);
  return JSON.parse(new TextDecoder().decode(raw));
}

export async function openVault(code) {
  const {password,secret,slot='first'} = await unlock(code);
  const canEdit = Boolean(secret);
  const home = await hash('home/' + password);
  const key = await crypto.subtle.importKey('raw',decode(await hash('data/' + password)),'AES-GCM',false,['encrypt','decrypt']);
  const url = db + '/homes/' + home;
  const seal = async (data, label) => {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const text = await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:bytes(label)},key,bytes(JSON.stringify(data)));
    return encode(iv) + ':' + encode(text);
  };
  const unseal = async (raw,label) => {
    const [iv,text] = raw.split(':').map(decode);
    return crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:bytes(label)},key,text);
  };
  const readIllustrations = async () => {
    const response = await fetch(new URL('./ilustraciones-v1.enc',import.meta.url));
    if (!response.ok) throw Error('Ilustraciones no disponibles');
    const plain = await unseal(await response.text(),'ilustraciones-v1');
    return JSON.parse(new TextDecoder().decode(plain));
  };
  const read = async path => {
    const response = await fetch(url + '/' + path + '.json',{cache:'no-store'});
    if (!response.ok) throw Error('Acceso denegado');
    const raw = await response.json();
    if (raw === null && path === 'changes/payload') return {};
    const plain = await unseal(raw,path);
    if (path === 'portrait') return new Blob([plain],{type:'image/jpeg'});
    return JSON.parse(new TextDecoder().decode(plain));
  };
  const save = async changes => {
    if (!canEdit) throw Error('Solo lectura');
    const nonce = crypto.randomUUID();
    const revision = (changes.revision || 0) + 1;
    const payload = await seal({...changes,revision},'changes/payload');
    const response = await fetch(url + '/changes.json?print=silent',{
      method:'PUT',body:JSON.stringify({nonce,proof:secret + nonce,payload,revision})
    });
    if (response.status===401 || response.status===403) throw Error('conflict');
    if (!response.ok) throw Error('No se guardó');
  };
  return {home,seal,read,readIllustrations,save,profile:{canEdit,slot}};
}
