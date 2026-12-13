const db = 'https://casamyg-1495368587-default-rtdb.firebaseio.com';
const bytes = s => new TextEncoder().encode(s);
const encode = data => btoa(String.fromCharCode(...new Uint8Array(data))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const decode = s => Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')), c => c.charCodeAt(0));
const hash = async s => encode(await crypto.subtle.digest('SHA-256', bytes(s)));
export const reader = secret => hash('read/' + secret).then(value => value.slice(0,32));
export async function openVault(code) {
  const canEdit = code.startsWith('G-');
  if (!/^[GM]-[A-Za-z0-9_-]{32}$/.test(code)) throw Error('Clave inválida');
  const secret = code.slice(2);
  const password = canEdit ? await reader(secret) : secret;
  const home = await hash('home/' + password);
  const key = await crypto.subtle.importKey('raw',decode(await hash('data/' + password)),'AES-GCM',false,['encrypt','decrypt']);
  const url = db + '/homes/' + home;
  const seal = async (data, label) => {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const text = await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:bytes(label)},key,bytes(JSON.stringify(data)));
    return encode(iv) + ':' + encode(text);
  };
  const read = async path => {
    const response = await fetch(url + '/' + path + '.json',{cache:'no-store'});
    if (!response.ok) throw Error('Acceso denegado');
    const raw = await response.json();
    if (raw === null && path === 'changes/payload') return {};
    const [iv,text] = raw.split(':').map(decode);
    const plain = await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:bytes(path)},key,text);
    return JSON.parse(new TextDecoder().decode(plain));
  };
  const save = async changes => {
    if (!canEdit) throw Error('Solo lectura');
    const nonce = crypto.randomUUID();
    const payload = await seal(changes,'changes/payload');
    const response = await fetch(url + '/changes.json?print=silent',{
      method:'PUT',body:JSON.stringify({nonce,proof:secret + nonce,payload})
    });
    if (!response.ok) throw Error('No se guardó');
  };
  return {home,seal,read,save,profile:{canEdit,person:canEdit?'guido':'maria'}};
}
