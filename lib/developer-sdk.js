export * from './privacy-sdk.js';
export {createReader,recover,decodeStored,parsePackage} from './phantom.js';
export {send,sha256} from '../sdk.js';
export class Ingraive{
 constructor({apiKey='',baseUrl='https://www.ingraive.tech'}={}){this.apiKey=apiKey;this.baseUrl=new URL(baseUrl);if(this.baseUrl.protocol!=='https:')throw Error('HTTPS required')}
 async call(op,params={}){const r=await fetch(new URL('/api/developer',this.baseUrl),{method:'POST',headers:{'content-type':'application/json',Authorization:'Bearer '+this.apiKey},body:JSON.stringify({op,...params})});const j=await r.json();if(!r.ok)throw Error(j.error||'Request failed');return j}
 async status(){const r=await fetch(new URL('/api/developer?op=health',this.baseUrl));if(!r.ok)throw Error('Status unavailable');return r.json()}
 async slot(){return this.call('slot')}
 async balance(wallet){return this.call('balance',{wallet})}
 async receipt(id){return this.call('receipt',{id})}
 async identity(wallet){const r=await fetch(new URL('/api/developer?op=identity&wallet='+encodeURIComponent(wallet),this.baseUrl));if(!r.ok)throw Error('Identity unavailable');return r.json()}
}
