/*!
 * @geoleaf-plugins/websocket v1.3.0
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */
const l="heartbeat-timeout",o=1e4;function a({auth:e}){return e?(e.type==="jwt"?[e.token]:[e.password,e.username]).filter(Boolean).sort((t,n)=>n.length-t.length):[]}function c(e,s){const t=a(e).reduce((n,r)=>n.replaceAll(r,"***"),s.message);return{...s,message:t}}export{o as C,l as H,c as r};
