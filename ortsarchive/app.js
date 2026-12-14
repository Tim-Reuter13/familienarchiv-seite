"use strict";
const byId=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n};
const norm=x=>String(x??"").toLocaleLowerCase("de").replace(/ß/g,"ss").replace(/ä/g,"ae").replace(/ö/g,"oe").replace(/ü/g,"ue").normalize("NFD").replace(/\p{Diacritic}/gu,"");
const words=x=>norm(x).trim().split(/\s+/).filter(Boolean);
const asText=a=>a.flat(Infinity).filter(x=>typeof x==="string"||typeof x==="number").join(" ");
const has=(terms,fields)=>terms.every(w=>norm(asText(fields)).includes(w));
const clear=(id,nodes,empty)=>byId(id).replaceChildren(...(nodes.length?nodes:[el("p","empty",empty)]));
function link(s){
 if(!s?.url||!/^https?:\/\//i.test(s.url))return el("span",null,s?.title??"");
 const a=el("a",null,s.title);a.href=s.url;a.target="_blank";a.rel="noopener noreferrer";return a;
}
function relationshipPairs(members){
 const parents=members.filter(m=>["Vater","Mutter"].includes(m.role));
 const spouses=members.filter(m=>["Ehemann","Ehefrau"].includes(m.role));
 const children=members.filter(m=>m.role==="Kind");
 const anchors=parents.length?parents:spouses.length===2?spouses:[];
 const pairs=children.flatMap(c=>anchors.map(p=>[p,c]));
 for(const [role, own] of [["Ehemann","des Ehemanns"],["Ehefrau","der Ehefrau"]]){
  const target=members.find(m=>m.role===role||(role==="Ehemann"&&m.role==="Vater")||(role==="Ehefrau"&&m.role==="Mutter"));
  if(target)for(const m of members)if(m.role.endsWith(own))pairs.push([m,target]);
 }
 return pairs;
}
function start(data){
 const {places,sources,events,surnameGroups,households}=data;
 const placesBy=new Map(places.map(p=>[p.id,p]));
 const houseBy=new Map(households.map(h=>[h.id,h]));
 const sourcesBy=new Map(sources.map(s=>[s.id,s]));
 const placeName=id=>placesBy.get(id)?.name??id;
 const sourceName=id=>sourcesBy.get(id)?.title??"";
 const placeFilter=byId("place"), typeFilter=byId("type"), search=byId("search"), reset=byId("reset");
 const labels={ortsleben:"Ortsleben seit 2000",familienregister:"Familienregister",haushaltsregister:"Haushaltsregister",taufbuch:"Taufbuch",adressbuch:"Adressbuch",steuer:"Steuerliste",aktenfund:"Archivakte",ortspresse:"Ortsmeldung",sterberegister:"Sterberegister",todesanzeige:"Todesanzeige",trauregister:"Trauung",gedenkbuch:"Nachruf / Gedenkbuch"};
 const kind=h=>h.kind??(h.year===1815?"haushaltsregister":"taufbuch");
 const matchingType=k=>!typeFilter.value||typeFilter.value===k;
 for(const p of places){const o=el("option",null,p.name);o.value=p.id;placeFilter.append(o)}

 function ranges(numbers){
  const spans=[];
  for(const n of [...new Set(numbers??[])].sort((a,b)=>a-b)){
   const last=spans.at(-1);
   if(last&&n===last[1]+1)last[1]=n;else spans.push([n,n]);
  }
  return spans.map(([a,b])=>a===b?String(a):a+"–"+b).join(", ");
 }
 const coverage=byId("archive-coverage");
 if(Array.isArray(data.coverage)){
  coverage.append(el("strong",null,"Stand der Erfassung nach Registerband"));
  for(const c of data.coverage){
   const hs=households.filter(h=>c.kind ? kind(h)===c.kind&&sourcesBy.get(h.source)?.url?.startsWith(c.url) : h.place===c.place&&kind(h)==="haushaltsregister");
   const p=el("p");p.append(el("strong",null,(c.band.endsWith("019")?"Aufhofen und Langenschemmern (gemeinsamer Band)":placeName(c.place))+": "),hs.length+" Gruppen · "+hs.reduce((n,h)=>n+h.members.length,0)+" Personennennungen · ",link({title:c.band+" öffnen",url:c.url}));
   const a=el("p",null,"Scans mit übernommenen Einträgen: "+ranges(c.scans)+". ");
   if(c.gaps.length)a.append("Dazwischen noch ohne Einträge: "+ranges(c.gaps)+".");
   if(c.reviewedOnly?.length)a.append(" Abgeglichen, ohne zusätzliche Einträge: "+ranges(c.reviewedOnly)+".");
   if(Number.isInteger(c.totalScans)){
    const section=Number.isInteger(c.familyStart)&&Number.isInteger(c.familyEnd)&&Number.isInteger(c.indexStart);
    const b=el("p",null,c.totalScans+" Scans gesamt"+(section ? " · Familienabschnitt "+c.familyStart+"–"+c.familyEnd+" · Index ab "+c.indexStart : "")+".");
    const open=c.remainingFamilySectionScans?.length;
    if(Number.isInteger(open))b.append(open ? " Noch ohne erste Auswertung: "+open+" Scans ("+ranges(c.remainingFamilySectionScans)+")." : " Der ganze Familienabschnitt ist erstmals gesichtet; einzelne Zeilen können noch offen sein.");
    coverage.append(p,b,a);
    if(c.scanDirectory){
     const entries=new Set(c.scans), reviewedOnly=new Set(c.reviewedOnly??[]);
     const checked=new Set([...entries,...reviewedOnly]).size;
     const listing=el("details","scan-directory");listing.id="scanliste-b019";
     listing.append(el("summary",null,"Alle "+c.totalScans+" Originalscans · "+checked+" gesichtet · "+(c.totalScans-checked)+" offen"));
     listing.append(el("p",null,"Mit Einträgen = mindestens ein übertragener Eintrag. Geprüft = keine neuen Einträge. Offen = noch nicht ausgewertet. Jede Nummer führt zum Original."));
     const grid=el("ol","scan-grid");
     for(let scan=1;scan<=c.totalScans;scan++){
      const label=entries.has(scan)?"mit Einträgen":reviewedOnly.has(scan)?"geprüft":"offen";
      const i=el("li",entries.has(scan)?"scan-entered":reviewedOnly.has(scan)?"scan-reviewed":"scan-open");
      i.append(link({title:"Scan "+scan,url:c.url+"?pg="+scan}),el("small",null,label));
      grid.append(i);
     }
     listing.append(grid);coverage.append(listing);
    }

   }else {
    coverage.append(p,a);
    if(c.kind==="trauregister"&&c.note)coverage.append(el("p",null,c.note));
   }
  }
  coverage.append(el("p",null,"Teilweise übertragen. Scans mit Einträgen sind nicht automatisch vollständig, und weitere Registerseiten können vor oder nach diesen Blöcken liegen."));
 }
 const modernPanel=byId("modern-news");
 if(modernPanel){
  const cards=(data.modern??[]).slice().sort((a,b)=>b.year-a.year).map(story=>{
   const node=eventCard(story);
   const ul=el("ul","members");
   for(const m of story.members){const li=el("li",null,m.name);li.append(el("small",null,m.role));ul.append(li);}
   if(ul.children.length)node.lastElementChild.append(ul);
   const a=el("a",null,"Im Archiv suchen");a.href="#netz";
   a.addEventListener("click",()=>{search.value=story.title;typeFilter.value="ortsleben";placeFilter.value="";render();});
   node.lastElementChild.append(a);return node;
  });
  clear("modern-news",cards,"Für diesen Ort sind noch keine jüngeren Meldungen verfügbar.");
 }
 const countNames=surnameGroups.reduce((sum,g)=>sum+g.names.length,0);
 const totalPersonEntries=households.reduce((sum,h)=>sum+h.members.length,0);
 const sourceKinds=new Map(households.map(h=>[h.source,kind(h)]));
 const pairs=households.reduce((sum,h)=>sum+relationshipPairs(h.members).length,0);
 byId("stats").replaceChildren(...[`${totalPersonEntries} Personennennungen`,`${households.length} Quellen- und Familiengruppen`,`${countNames} Namensnennungen`,`${pairs} Eltern-Kind-Verbindungen`].map(t=>el("span",null,t)));

 const nfmt=new Intl.NumberFormat("de-DE");
 const nf=n=>nfmt.format(n);
 const stat=byId("archive-statistics");
 const cards=el("div","stat-grid");
 const references=new Set(households.flatMap(h=>(h.relatedGroupIds??[]).map(id=>[h.id,id].sort().join("|")))).size;
 for(const [label,value] of [
  ["Personennennungen",totalPersonEntries],["Quellen- und Familiengruppen",households.length],
  ["Quellenbelege",sources.length],["Zeitstrahleinträge",events.length],
  ["Verknüpfungen zwischen Gruppen",references]
 ]){
  const card=el("div","stat-card");
  card.append(el("strong",null,nf(value)),el("span",null,label));cards.append(card);
 }
 stat.append(cards);
 const book=data.coverage?.find(c=>c.scanDirectory);
 if(book){
  const filled=new Set(book.scans).size;
  const checked=new Set([...book.scans,...book.reviewedOnly??[]]).size;
  const pct=Math.round(100*checked/book.totalScans);
  const item=el("div","stat-panel");
  item.append(el("h3",null,"Gemeinsames Familienregister B 019"));
  item.append(el("p",null,nf(checked)+" von "+nf(book.totalScans)+" Scans gesichtet ("+pct+" %) · "+nf(book.totalScans-checked)+" offen"));
  const progress=el("progress","stat-progress");progress.max=book.totalScans;progress.value=checked;
  progress.setAttribute("aria-label","Sichtung des Familienregisters B 019");item.append(progress);
  item.append(el("p","stat-note",nf(filled)+" Scans mit übertragenen Einträgen · "+nf(checked-filled)+" ohne neue Einträge"));
  const jump=el("a",null,"Alle Originalscans und ihren Bearbeitungsstand anzeigen");jump.href="#scanliste-b019";
  jump.addEventListener("click",()=>{const listing=byId("scanliste-b019");if(listing) listing.open=true;});
  item.append(jump);stat.append(item);
 }
 const villages=el("div","stat-panel"),table=el("table","stat-table");
 villages.append(el("h3",null,"Aufteilung nach Ort"));const head=el("thead"),tr=el("tr");
 for(const label of ["Ort", "Gruppen", "Nennungen"]){const th=el("th",null,label);th.scope="col";tr.append(th);}
 head.append(tr);const body=el("tbody");
 for(const p of places){
  const matched=households.filter(h=>h.place===p.id);const r=el("tr");
  const name=el("th",null,p.name);name.scope="row";
  r.append(name,el("td",null,nf(matched.length)),el("td",null,nf(matched.reduce((n,h)=>n+h.members.length,0))));body.append(r);
 }
 table.append(head,body);villages.append(table);stat.append(villages);
 function matchingPlace(p){return !placeFilter.value||p===placeFilter.value}
 function appendSource(node,source){const s=sourcesBy.get(source);if(s){const p=el("p");p.append("Quelle: ",link(s));node.append(p)}}
 function badge(p){return el("span","badge",placeName(p))}
 function eventCard(e){
  const n=el("article","event"), yy=el("span","year",e.year), body=el("div");
  body.append(badge(e.place),el("h3",null,e.title),el("p",null,e.detail));appendSource(body,e.source);n.append(yy,body);return n;
 }
 function householdCard(h,terms){
  const n=el("details","card");n.id="gruppe-"+h.id;if(terms.length)n.open=true;
  const header=el("summary",null,h.title);header.append(el("br"),badge(h.place),el("span","badge",labels[kind(h)]),el("span","badge",h.year??"ohne Jahr"),el("span","badge",`${h.members.length} Nennungen`));n.append(header);
  const b=el("div"), rels=relationshipPairs(h.members);
  if(h.detail)b.append(el("p",null,h.detail));
  if(rels.length){
   b.append(el("strong",null,"Belegte Eltern und Kinder"));
   const edges=el("div","edges");
   for(const [parent,child] of rels){
    const row=el("div","edge");row.setAttribute("aria-label",`${parent.name}: Elternteil von ${child.name}`);
    const bar=el("b");bar.setAttribute("aria-hidden","true");row.append(el("span",null,parent.name),bar,el("span",null,child.name));edges.append(row);
   }
   b.append(edges);
  }else b.append(el("p",null,["adressbuch","sterberegister","ortspresse","aktenfund","ortsleben"].includes(kind(h))?"Einzelnennungen dieser Quelle, keine Haushalts- oder Verwandtschaftsgruppe.":"Gemeinsam erfasst; keine Eltern-Kind-Kante aus dieser Aufnahme abgeleitet."));
  const list=el("ul","members");for(const m of h.members){const li=el("li",null,m.name),info=[m.role,m.birth&&`Geburt: ${m.birth}`].filter(Boolean).join(" · ");if(info)li.append(el("small",null,info));list.append(li)}b.append(list);
  if(h.relatedGroupIds?.length){
   const links=el("p");links.append(el("strong",null,"Verknüpfte Quellen und Familienblätter: "));
   for(const id of h.relatedGroupIds){const other=houseBy.get(id);if(!other)continue;
    const a=el("a",null,other.title);a.href="#gruppe-"+id;a.addEventListener("click",ev=>{
     ev.preventDefault();search.value="";placeFilter.value="";typeFilter.value="";render();
     const target=byId("gruppe-"+id);if(target){target.open=true;target.scrollIntoView({block:"start"});target.querySelector("summary")?.focus({preventScroll:true});}
    });links.append(a," · ");
   }b.append(links);
  }appendSource(b,h.source);
  const proof=sourcesBy.get(h.source);
  if(/^belege\/[a-z0-9-]+\.png$/i.test(proof?.image??"")){
   const a=el("a","proof-scan");a.href=proof.image;a.target="_blank";a.rel="noopener noreferrer";
   const im=el("img");im.src=proof.image;im.alt=proof.title+" (Zeitungsausschnitt)";im.loading="lazy";a.append(im);b.append(a);
  }
  n.append(b);return n;
 }
 function namesCard(g,terms){
  const n=el("article","simple"), list=el("ul","names");
  n.append(badge(g.place),el("h3",null,`${g.year} · ${g.names.length} Namensnennungen`));
  for(const name of g.names){if(!terms.length||has(terms,[name,placeName(g.place),g.year,sourceName(g.source)]))list.append(el("li",null,name))}
  n.append(list);appendSource(n,g.source);return n;
 }
 function historicHouseCards(terms){
  const index=new Map();
  for(const h of households){
   if(kind(h)!=="sterberegister"||!matchingPlace(h.place)||!matchingType("sterberegister"))continue;
   const source=sourcesBy.get(h.source);
   if(!source?.url)continue;
   const book=source.url.split("?")[0];
   for(const m of h.members){
    const number=m.role?.match(/Hausnr\.\s*(\d+[a-z]?)/i)?.[1];
    if(!number||!has(terms,[m.name,m.role,h.year,placeName(h.place),number]))continue;
    const k=JSON.stringify([h.place,book,number]);
    if(!index.has(k))index.set(k,{place:h.place,number,members:[]});
    index.get(k).members.push({m,h,source});
   }
  }
  return [...index.values()].sort((a,b)=>a.place.localeCompare(b.place)||a.number.localeCompare(b.number,"de",{numeric:true})).map(x=>{
   const card=el("details","card"),head=el("summary",null,"Hausnr. "+x.number);head.append(" ",badge(x.place));
   const list=el("ul","members");
   for(const {m,h,source} of x.members.sort((a,b)=>a.h.year-b.h.year)){
    const row=el("li",null,m.name);
    row.append(el("small",null,m.role),link({...source,title:"Registerscan öffnen"}));list.append(row);
   }
   card.append(head,list);return card;
  });
 }
 function render(){
  const terms=words(search.value);
  const hs=households.filter(h=>matchingPlace(h.place)&&matchingType(kind(h))&&has(terms,[h.title,h.detail,h.year,placeName(h.place),sourceName(h.source),h.members.map(m=>[m.name,m.role,m.birth])]));
  const gs=surnameGroups.filter(g=>matchingType("steuer")&&matchingPlace(g.place)&&g.names.some(n=>has(terms,[n,placeName(g.place),g.year,sourceName(g.source)])));
  const es=events.filter(e=>matchingPlace(e.place)&&matchingType(sourceKinds.get(e.source))&&has(terms,[e.title,e.detail,e.year,placeName(e.place),sourceName(e.source)])).sort((a,b)=>(parseInt(a.year)||0)-(parseInt(b.year)||0));
  clear("timeline",es.map(eventCard),"Keine passenden Ereignisse.");
  clear("network",hs.map(h=>householdCard(h,terms)),"Keine passenden Haushalte.");
  clear("house-index",historicHouseCards(terms),"Keine passenden Hausnummern aus Sterberegistern.");
  clear("surnames",gs.map(g=>namesCard(g,terms)),"Keine passenden Namensnachweise.");
  reset.hidden=!search.value&&!placeFilter.value&&!typeFilter.value;
  byId("status").textContent=`${es.length} Zeitstrahleinträge · ${hs.length} Gruppen · ${gs.reduce((a,g)=>a+g.names.filter(n=>has(terms,[n,placeName(g.place),g.year,sourceName(g.source)])).length,0)} Namensnennungen`;
 }
 clear("sources",sources.map(s=>{const n=el("article","simple");n.append(el("h3",null,s.title));if(s.detail)n.append(el("p",null,s.detail));if(s.url){const a=link({...s,title:"Original oder Katalog öffnen"});n.append(a)}return n}),"Keine Quellen vorhanden.");
 search.addEventListener("input",render);placeFilter.addEventListener("change",render);typeFilter.addEventListener("change",render);reset.addEventListener("click",()=>{search.value="";placeFilter.value="";typeFilter.value="";render();search.focus()});render();
}

async function openArchive() {
 const slug=document.querySelector("[data-ortsarchiv]")?.dataset.ortsarchiv;
 const request=slug ? fetch("../ortsarchive/neuzeit-data.json?v=1").then(r=>{if(!r.ok)throw Error(r.status);return r.json();}) : Promise.resolve({});
 const original=slug==="sulmingen" ? Promise.resolve({places:[{id:"sulmingen",name:"Sulmingen"}],sources:[],events:[],surnameGroups:[],households:[]}) : fetch("./data.json.gz").then(r=>{
  if(!r.ok||!r.body)throw Error(r.status);
  return new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).json();
 });
 const [base,all]=await Promise.all([original,request.catch(e=>{if(slug==="sulmingen")throw e;return {};} )]);
 if(slug==="schemmerhofen"&&!base.places.some(p=>p.id===slug))base.places.push({id:slug,name:"Schemmerhofen (Gemeinde)"});
 const modern=(all[slug]??[]).map(s=>({...s,place:base.places.find(p=>p.id===slug)?.id??base.places[0]?.id,source:s.id}));
 base.modern=modern;
 base.sources.unshift(...modern.map(s=>({id:s.id,title:s.sourceTitle,url:s.url})));
 base.events.unshift(...modern);
 base.households.unshift(...modern.map(s=>({...s,kind:"ortsleben"})));
 return base;
}
openArchive().then(start).catch(()=>{byId("status").textContent="Die Archivdaten konnten nicht geladen werden. Bitte lade die Seite neu."});
