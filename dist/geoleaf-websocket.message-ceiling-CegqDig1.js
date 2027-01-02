/*!
 * @geoleaf-plugins/websocket v1.3.0
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */
const E=33554432,h=6e4;function i(e,t){return e.length>t?!0:e.length*3>t&&new TextEncoder().encode(e).length>t}class a{_transport;_report;_max;_saidAt=-6e4;constructor(t,r,s){this._transport=t,this._report=r,this._max=typeof s=="number"&&s>0?s:33554432}isOver(t,r){const s=this._max;if(!(typeof t=="string"?i(t,s):t.length>s))return!1;const n=this._transport,o=performance.now();o-this._saidAt>=6e4&&(this._saidAt=o,this._report.say(`[websocket] "${n}": a message over \`maxMessageBytes\` (${s}) was set aside.`));for(const _ of r())this._report.drop({transport:n,channel:_,maxMessageBytes:s});return!0}}export{a as M};
