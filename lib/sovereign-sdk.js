export * from './sovereign.js';
export {generateIdentity,fingerprint,signProof,verifyProof,seal,open,backup,restore} from './privacy-sdk.js';
import {actionMessage,nonce} from './sovereign.js';
import {fingerprint,signProof} from './privacy-sdk.js';
export async function signedRequest({base='https://www.ingraive.tech',owner,identity,op,data,fetcher=fetch}){const u=new URL(base);if(u.protocol!=='https:')throw Error('HTTPS required');const action={owner,agent:await fingerprint(identity.public),nonce:nonce(),at:Date.now(),op,data};const res=await fetcher(u.origin+'/api/sovereign',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({op,action,proof:signProof(actionMessage(action),identity)}),signal:AbortSignal.timeout(55000)});const body=await res.json();if(!res.ok)throw Error(body.error||'Sovereign request failed');return body}
