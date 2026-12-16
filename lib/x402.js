import {CAIP,USDC,paymentMemo,canonical,isId} from './sovereign.js';
export const FACILITATOR='https://facilitator.payai.network';
export const RESOURCE_ORIGIN='https://www.ingraive.tech';
export function requirement(order,feePayer){if(!isId(order.id)||!feePayer||!/^\d+$/.test(String(order.price)))throw Error('Invalid order requirements');return {scheme:'exact',network:CAIP,amount:String(order.price),asset:USDC,payTo:order.seller,maxTimeoutSeconds:120,extra:{feePayer,memo:paymentMemo(order.id)}}}
export function challenge(order,accepted){return {x402Version:2,error:'Payment required',resource:{url:RESOURCE_ORIGIN+'/api/sovereign?op=x402&id='+order.id,description:'Encrypted memory license '+order.id,mimeType:'application/json'},accepts:[accepted]}}
export function matches(payload,order,accepted){const c=challenge(order,accepted);return payload?.x402Version===2&&canonical(payload.accepted)===canonical(accepted)&&canonical(payload.resource)===canonical(c.resource)&&typeof payload.payload?.transaction==='string'&&payload.payload.transaction.length<=4096}
export function facilitatorKind(data){return data?.kinds?.find(x=>x.x402Version===2&&x.scheme==='exact'&&x.network===CAIP&&typeof x.extra?.feePayer==='string')||null}
