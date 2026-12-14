"use strict";
const $=id=>document.getElementById(id);
function tag(t,c,txt){const e=document.createElement(t);if(c)e.className=c;if(txt!=null)e.textContent=txt;return e}
function link(text,url){const a=tag("a",null,text);a.href=url;return a}
const norm=v=>String(v??"").toLocaleLowerCase("de").replace(/ß/g,"ss").normalize("NFD").replace(/\p{Diacritic}/gu,"");
const q=new URLSearchParams(location.search);
const filters=$("profile-filters"),search=$("name"),place=$("place"),root=$("profiles"),stat=$("profile-status");
const href=(pid,loc)=>{const a=new URLSearchParams();if(pid)a.set("person",pid);if(loc)a.set("ort",loc);return "./"+(a.size?"?"+a:"")};
function external(text,url){
 if(!/^https:\/\//.test(url))return tag("span",null,text);
 const a=link(text,url);a.target="_blank";a.rel="noopener noreferrer";return a;
}
function start(data){
 const people=data.people.slice().sort((a,b)=>a.name.localeCompare(b.name,"de")||a.id.localeCompare(b.id,"de"));
 const places=data.places;
 for(const [key,name] of Object.entries(places)){const e=tag("option",null,name);e.value=key;place.append(e)}
 const current=q.get("person");const sel=q.get("ort");
 if(sel&&Object.hasOwn(places,sel))place.value=sel;
 const known=current&&people.find(p=>p.id===current);
 if(known){
  document.title=known.name+" · Personenprofile";$("page-title").textContent=known.name;
  $("intro").textContent=known.places.map(p=>places[p]).join(" · ")+" · "+known.facts.length+" belegte "+(known.facts.length===1?"Nennung":"Nennungen");
  filters.hidden=true;root.className=""; stat.replaceChildren(link("← Zurück zu den Personenprofilen",href(null,place.value)));
  if(known.note)root.append(tag("p","simple",known.note));
  const history=tag("section","timeline");
  for(const f of known.facts){
   const h=tag("article","event");const b=tag("div");
   b.append(tag("span","badge",places[f.place]),tag("h2",null,f.title),tag("p",null,f.role),tag("p",null,f.detail),external(f.source,f.url));
   b.append(tag("br"),link("Ortsarchiv "+places[f.place],"../../"+f.place+"/#neuzeit"));h.append(tag("span","year",String(f.year)),b);history.append(h);
  }
  root.append(history);return;
 }
 function render(){
  const terms=norm(search.value).trim().split(/\s+/).filter(Boolean);
  const matches=people.filter(p=>(!place.value||p.places.includes(place.value))&&terms.every(w=>norm([p.name,...p.places.map(i=>places[i]),...p.facts.flatMap(f=>[f.role,f.year])].join(" ")).includes(w)));
  stat.textContent=(current&&!known?"Dieses Profil ist nicht vorhanden. ":"")+matches.length+" von "+people.length+" Profilen";
  root.replaceChildren(...matches.map(p=>{
   const e=tag("article","simple"),heading=tag("h2");heading.append(link(p.name,href(p.id,place.value)));
   e.append(heading,tag("p","badge",p.places.map(i=>places[i]).join(" · ")),tag("p","profile-roles",p.facts[0].role),tag("small",null,p.facts.length+" belegte "+(p.facts.length===1?"Nennung":"Nennungen")));return e;
  }));
  if(!matches.length)root.append(tag("p",null,"Keine passenden Profile."));
 }
 search.addEventListener("input",render);place.addEventListener("change",render);render();
}
fetch("daten.json?v=1").then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).then(start).catch(()=>{stat.textContent="Die Profildaten konnten nicht geladen werden. Bitte lade die Seite neu."});
