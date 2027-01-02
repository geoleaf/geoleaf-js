/*!
 * @geoleaf-plugins/routing v3.2.1
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */
import{r as E,g as P,i as j,h as L,j as C,e as G,k as O}from"./geoleaf-routing.entry-G4HSuGRx.js";const T=/(?![\t\n\r\x7f-\x9f])[\p{Cc}\p{Cs}\uFFFE\uFFFF]/gu;function m(t){return t.replace(T,"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;")}function g(t){if(typeof t=="number")return Number.isFinite(t)?t:null;if(typeof t!="string"||t.trim()==="")return null;const e=Number(t);return Number.isFinite(e)?e:null}function k(t){if(!Array.isArray(t))return null;const e=t,n=g(e[0]),o=g(e[1]);if(n===null||o===null)return null;const i=g(e[2]);return i===null?{lon:n,lat:o}:{lon:n,lat:o,alt:i}}function A(t){return f(t).flatMap(e=>k(e)??[])}function f(t){return Array.isArray(t)?t:[]}function _(t){const e=t.alt===void 0?"":`<ele>${t.alt}</ele>`;return`      <trkpt lat="${t.lat}" lon="${t.lon}">${e}</trkpt>`}function v(t){return`    <trkseg>
${A(t).map(_).join(`
`)}
    </trkseg>`}function q({name:t,description:e,geometry:n}){const{type:o,coordinates:i}=n,s=e===void 0?"":`    <desc>${m(e)}</desc>
`,c=(r,u,p)=>`  <${r}${u}>
    <name>${m(t)}</name>
${s}${p}  </${r}>`;if(o==="Point"){const r=k(i);return r?c("wpt",` lat="${r.lat}" lon="${r.lon}"`,""):""}if(o==="LineString")return c("trk","",`${v(i)}
`);if(o==="MultiLineString"){const r=f(i).map(v).join(`
`);return c("trk","",`${r}
`)}let a=i;o==="MultiPolygon"?a=f(f(i)[0])[0]:o==="Polygon"&&(a=f(i)[0]);const l=A(a).map(r=>`    <rtept lat="${r.lat}" lon="${r.lon}"></rtept>`).join(`
`);return c("rte","",`${l}
`)}function B(t,e,n=[]){const o=t.map(q).filter(s=>s!==""),i=n.length>0?`<desc>${m(n.join(" \u2014 "))}</desc>`:"";return`<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="GeoLeaf" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata><name>${m(e)}</name>${i}</metadata>
${o.join(`
`)}
</gpx>`}function D(){return globalThis.GeoLeaf?.Security}function X(t){if(typeof t!="string")return"";const e=D()?.stripHtml;if(typeof e=="function")return e(t);if(typeof DOMParser<"u"){const n=new DOMParser().parseFromString(t,"text/html");return n.body.querySelectorAll("script, style").forEach(o=>o.remove()),n.body.textContent??""}return t.replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi,"").replace(/<[^>]*>/g,"")}const H=1e4,I=80;function w(t){const e=t.map(n=>n[2]);return e.some(n=>n)?e:t.map(()=>{})}function F([t,e],n){return n===void 0?[t,e]:[t,e,n]}function J(t){return{parts:t.map(e=>{const n=w(e);return e.map((o,i)=>F(o,n[i]))}),credits:[]}}function U(t,e){const{distances:n,elevations:o}=e,i=n.length-1,s=[0];t.forEach((l,r)=>{const u=t[r-1];u&&s.push((s[r-1]??0)+G(u,l))});const c=(n[i]??0)/(s[s.length-1]||1);let a=1;return s.map(l=>{const r=l*c;for(;a<i&&(n[a]??0)<r;)a++;const[u=0,p=0]=[n[a-1],n[a]],[h=NaN,N=NaN]=[o[a-1],o[a]],S=p>u?Math.min(1,Math.max(0,(r-u)/(p-u))):0,x=h+(N-h)*S;return Number.isFinite(x)?Math.round(x*10)/10:void 0})}function W(t){return O(t)}async function b(t){const e=C()?.ElevationProfile,n=W(e)?e:null,o=AbortSignal.timeout(H),i=new Set,s=[];for(const c of t){const a=w(c);let l=[];if(a.includes(void 0)&&!o.aborted){const r=await n?.compute?.(c,{signal:o}).catch(()=>null);r?.ok&&(l=U(c,r.profile),r.profile.credits.forEach(u=>i.add(u)))}s.push(c.map((r,u)=>F(r,a[u]??l[u])))}return{parts:s,credits:[...i]}}function z(t){return`${[...[...t].map(n=>n<" "||'\\/:*?"<>|'.includes(n)?" ":n).join("").replace(/\s+/g," ").trim().replace(/^\.+|\.+$/g,"")].slice(0,I).join("").trim()||"GeoLeaf"}.gpx`}function y(t,{parts:e,credits:n}){const o=l=>X(l).replace(/\s+/g," ").trim(),i=new Set([...t.credits,...n].map(o).filter(Boolean)),s=t.stops.map(l=>({name:l.name,geometry:{type:"Point",coordinates:l.coordinates}})),c={name:t.name,geometry:{type:"MultiLineString",coordinates:e}},a=B([...s,c],t.name,[...i]);P(new Blob([a],{type:"application/gpx+xml"}),z(t.name)),e.some(l=>l.some(r=>r[2]===void 0))&&j()?.info(L("routing.gpx.noAltitude"))}let d=null,$=!1;const M=t=>JSON.stringify(t.parts);async function K(t){const e=M(t);if(d?.key===e)return;const n={key:e,elevated:null};d=n,n.elevated=await b(t.parts)}async function Q(t){const e=d?.key===M(t)?d.elevated:null;if(e)return y(t,e);if(E())return y(t,J(t.parts));if(!$){$=!0;try{y(t,await b(t.parts))}finally{$=!1}}}export{Q as exportTrack,K as prepare};
