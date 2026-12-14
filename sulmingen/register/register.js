"use strict";
const $=id=>document.getElementById(id);
function tag(t,text){const e=document.createElement(t);if(text!=null)e.textContent=text;return e}
const norm=v=>String(v??"").toLocaleLowerCase("de").replace(/ß/g,"ss").normalize("NFD").replace(/\p{Diacritic}/gu,"");
function start(data){
 const kind=$("kind"),box=$("rows"),status=$("status"),q=$("query"),from=$("from"),until=$("until");
 for(const k of [...new Set(data.map(r=>r.kind))].sort()){const o=tag("option",k);o.value=k;kind.append(o)}
 const param=new URLSearchParams(location.search);q.value=param.get("q")??"";
 function draw(){
  const words=norm(q.value).trim().split(/\s+/).filter(Boolean);
  const a=Number(from.value)||0,b=Number(until.value)||Infinity;
  if(a>b){status.textContent="Das Startjahr liegt nach dem Endjahr.";box.replaceChildren();return;}
  const rows=data.filter(r=>(!kind.value||r.kind===kind.value)&&(r.year==null?(!from.value&&!until.value):r.year>=a&&r.year<=b)&&words.every(w=>norm([r.year,r.kind,r.title,r.detail,r.source,...r.names].join(" ")).includes(w)));
  status.textContent=rows.length+" von "+data.length+" Registereinträgen";
  box.replaceChildren(...rows.map(r=>{
   const node=tag("article");node.className="event";
   const date=tag("span",r.year??"o. J.");date.className="year";
   const wrap=tag("div");const badge=tag("span",r.kind);badge.className="badge";
   wrap.append(badge,tag("h2",r.title),tag("p",r.detail));
   if(/^https:\/\//.test(r.url)){const link=tag("a",r.source);link.href=r.url;link.target="_blank";link.rel="noopener noreferrer";wrap.append(link)}
   for(const s of r.related??[]){if(/^https:\/\//.test(s.url)){const link=tag("a",s.label);link.href=s.url;link.target="_blank";link.rel="noopener noreferrer";wrap.append(tag("p"),link)}}
   if(r.kind==="Urkunde"&&r.names.length)wrap.append(tag("p",r.names.join(" · ")));
   node.append(date,wrap);return node
  }));
 }
 for(const e of [kind,q,from,until])e.addEventListener("input",draw);draw();
}
fetch("daten.json?v=7",{cache:"no-cache"}).then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).then(start).catch(()=>{$("status").textContent="Das Register konnte nicht geladen werden."});
