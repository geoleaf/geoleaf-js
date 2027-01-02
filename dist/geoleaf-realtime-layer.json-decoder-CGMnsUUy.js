/*!
 * @geoleaf-plugins/realtime-layer v2.2.0
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */
function n(r){return typeof r=="object"&&r!==null&&!Array.isArray(r)}function s(r){if(!n(r))return null;const e={};return(typeof r.id=="string"||typeof r.id=="number")&&(e.id=r.id),n(r.properties)&&(e.properties=r.properties),n(r.geometry)&&typeof r.geometry.type=="string"&&(e.geometry=r.geometry),e}function o(r,e){const t=(e?r.properties?.[e]:void 0)??r.id??r.properties?.id??r.properties?._id;return t==null?"":typeof t=="object"?JSON.stringify(t):String(t)}class p{#e;constructor(e={}){this.#e=e.idField}decode(e){const i=this._parse(e);return this._toUpdates(i)}_parse(e){if(typeof e!="string")return e;try{return JSON.parse(e)}catch{return[]}}_toUpdates(e){return Array.isArray(e)?this._entries(e):n(e)?e.type==="FeatureCollection"?Array.isArray(e.features)?this._entries(e.features):[]:e.type==="Feature"?this._entries([e]):[]:[]}_entries(e){return e.flatMap(i=>{const t=s(i);return t?[this._featureToUpdate(t)]:[]})}_featureToUpdate(e){return{id:o(e,this.#e),properties:e.properties??{},...e.geometry!=null&&{geometry:e.geometry},action:"upsert"}}}export{p as JsonDecoder};
