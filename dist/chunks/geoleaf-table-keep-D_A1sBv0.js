/*!
 * @geoleaf/core v3.33.1
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */
import{Y as a}from"./geoleaf-chunk-geojson-BfaPbLxx.js";import{L as i,u as s}from"./geoleaf-chunk-core-utils-DYm3O2mv.js";import{J as u}from"./geoleaf-join-engine-entry-XKXn3iXx.js";import"./geoleaf-bundle-esm-entry-B-1ntZvL.js";import"./geoleaf-chunk-ui-controls-jyg0TnTh.js";const c="offline.joinTable:";function f(e){const t=typeof document<"u"?document.baseURI:void 0;try{return c+new URL(e,t).href}catch{return c+e}}async function l(e,t){const n=a.DB;if(!n?.getPreference)return null;let r;try{r=await n.getPreference(f(e),null)}catch{return null}const o=r?.text;if(typeof o!="string")return null;if(new TextEncoder().encode(o).byteLength>t)throw new u("limit",`The kept table is over ${t} bytes`);return o}async function p(e,t){const n=a.DB;if(!n?.setPreference)return!1;try{const r={text:t,keptAt:Date.now()};return await n.setPreference(f(e),r),!0}catch(r){return i.warn(`[GeoLeaf.Join] the table "${e}" was not kept:`,s(r)),!1}}export{p as keepTable,l as readKeptTable};
