/*!
 * @geoleaf/core v3.28.0
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */
import{b as l}from"./geoleaf-chunk-geojson-Sigt_P34.js";import{k as a}from"./geoleaf-chunk-core-utils-DPsgV8N5.js";const i=.5;function u(t){const o=t.getBearing?.()??0,e=t.getPitch?.()??0;return Math.abs(o)>i||Math.abs(e)>i}function g(t){const o=document.createElement("div");o.className="maplibregl-ctrl gl-map-compass";const e=document.createElement("button");e.type="button",e.className="gl-map-compass__button";const c=document.createElement("span");c.className="gl-map-compass__needle",c.setAttribute("aria-hidden","true"),e.appendChild(c),o.appendChild(e);const n=()=>{const s=t.getBearing?.()??0,r=t.getPitch?.()??0;o.hidden=!u(t),c.style.transform=`rotate(${-s}deg)`,e.setAttribute("aria-label",a("map_access.compass.label",String(Math.round((s%360+360)%360)),String(Math.round(r))))};e.addEventListener("click",()=>{const s=t.getCanvas?.();s&&s.tabIndex>=0&&s.focus(),t.resetNorthPitch?.(),l(a("map_access.compass.reset"),{key:"map-access:compass"})}),t.on("rotate",n),t.on("pitch",n),t.on("moveend",n),n();const m=t.addControl(o,"topright");return()=>{t.off("rotate",n),t.off("pitch",n),t.off("moveend",n),m.remove()}}export{g as mountCompass};
