const paths={
 home:'M2 11 12 3l10 8M5 9v12h5v-7h4v7h5V9',
 car:'M3 17v-5l2-2 2-6h10l2 6 2 2v5H3ZM5 10h14M6 14h2m8 0h2M5 17v3m14-3v3',
 gift:'M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8C2 8 5-3 12 8c7-11 10 0 0 0Z',
 cart:'M2 4h3l3 12h11l3-9H6M11 20a1 1 0 1 1-2 0 1 1 0 1 1 2 0m8 0a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
 wifi:'M2 8q10-9 20 0M5 12q7-7 14 0M8 16q4-4 8 0M12 20h.01',
 shield:'M12 2 4 5v6q0 7 8 11 8-4 8-11V5zM8 12l3 3 5-6',
 alarm:'M5 16v-6a7 7 0 0 1 14 0v6l2 2H3zM10 21h4',
 screen:'M3 4h18v13H3zM12 17v4m-4 0h8M10 8l4 3-4 2z',
 case:'M3 7h18v14H3zM8 7V3h8v4M7 7v14m10-14v14',
 unknown:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3l-1 1v1m0 3h.01',
 receipt:'M5 2h14v20l-3-2-4 2-4-2-3 2zM9 7h6m-6 4h6m-6 4h3',
 percent:'M5 19 19 5M9 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0m10 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 card:'M2 5h20v14H2zM2 10h20M6 15h4',
 clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
 chart:'M10 3a9 9 0 1 0 11 11H10zM14 2v8h8a9 9 0 0 0-8-8Z',
 person:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
 people:'M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 21a7 7 0 0 1 14 0M17 4q6 4 0 7m1 4q4 1 4 6',
 heart:'M12 21 4 13C-3 5 7 0 12 7c5-7 15-2 8 6zM6 12h3l2-2 2 4 2-2h3',
 wallet:'M20 8H4a2 2 0 0 1 0-4h14v4M2 6v13a2 2 0 0 0 2 2h16V8M21 12h-6v5h6z',
 pin:'M12 22S4 14 4 10a8 8 0 1 1 16 0c0 4-8 12-8 12ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 tool:'M21 4l-5 5-2-2 4-5a6 6 0 0 0-8 8L2 18l4 4 8-8a6 6 0 0 0 7-10Z',
 calendar:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M8 15h3',
 plug:'M8 3v6m8-6v6M5 9h14v2a7 7 0 0 1-14 0ZM12 18v4',
 down:'M6 9l6 6 6-6'
};
const categories=[
 [/compra|regalo/i,'gift'],[/seguro|asegur|póliza/i,'shield'],[/auto|transporte|peugeot|fiat|patente|modelo/i,'car'],
 [/identificar/i,'unknown'],[/ocio|alojamiento/i,'case'],[/alarma/i,'alarm'],[/internet|telefon|flow|personal donizetti/i,'wifi'],
 [/comida|super/i,'cart'],[/digital/i,'screen'],[/medif/i,'heart'],[/ambos|compart/i,'people'],[/personales|contacto/i,'person'],
 [/interés|intereses|iva|percep/i,'percent'],[/casa/i,'home'],[/dirección/i,'pin'],[/vencimiento|vtv/i,'calendar'],
 [/service|auxilio/i,'tool'],[/luz|agua|gas$/i,'plug']
];
export function symbol(label){
 return categories.find(([pattern])=>pattern.test(label))?.[1]||'receipt';
}
export function icon(name){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 24 24');
 svg.setAttribute('aria-hidden','true');
 svg.setAttribute('class','glyph '+name);
 const path=document.createElementNS(svg.namespaceURI,'path');
 path.setAttribute('d',paths[name]);
 svg.append(path);
 return svg;
}
export function mark(element,name=symbol(element.textContent)){
 element.classList.add('marked');
 const text=document.createElement('span');
 text.append(...element.childNodes);
 element.append(icon(name),text);
 return element;
}
