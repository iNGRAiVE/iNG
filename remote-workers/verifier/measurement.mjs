import {createHash,timingSafeEqual} from 'node:crypto';
import {canonical} from '../../lib/sovereign.js';
const requireIt=(ok,m)=>{if(!ok)throw Error(m)};
const h=v=>Buffer.from(v).toString('hex');
export function quoteMeasurement(result){
 requireIt(result.status==='UpToDate'&&Array.isArray(result.advisory_ids)&&result.advisory_ids.length===0,'Unacceptable TCB status');
 const r=result.report;requireIt(r?.type==='td10'||r?.type==='td15','Unsupported TDX report');
 const report=r.type==='td15'?r.data.base:r.data;
 requireIt(report&&report.tdAttributes?.length===8&&(report.tdAttributes[0]&1)===0,'Debug TDX rejected');
 const fields=['mrTd','rtMr0','rtMr1','rtMr2','rtMr3','mrConfigId','mrOwner','mrOwnerConfig','mrSeam','mrSignerSeam','tdAttributes','xfam','seamAttributes'];
 const v={type:r.type};for(const f of fields){requireIt(report[f]?.length===(['tdAttributes','xfam','seamAttributes'].includes(f)?8:48),'Missing measurement '+f);v[f]=h(report[f])}
 if(r.type==='td15'){requireIt(r.data.mrServiceTd?.length===48&&r.data.mrServiceTd.every(b=>b===0),'Service TD not accepted');v.mrServiceTd=h(r.data.mrServiceTd)}
 return {measurement:createHash('sha256').update(canonical(v)).digest('hex'),fields:v,reportData:Buffer.from(report.reportData||[])};
}
export function verifyBinding(parsed,challenge,publicKey,measurement){
 requireIt(/^[a-f0-9]{64}$/.test(challenge)&&/^[a-f0-9]{64}$/.test(measurement)&&typeof publicKey==='string'&&publicKey.length===88&&Buffer.from(publicKey,'base64').length===65,'Invalid challenge or key');
 const expected=Buffer.alloc(64);createHash('sha256').update('iNGRAiVE/TEE/v1\n'+challenge+'\n'+publicKey).digest().copy(expected);
 requireIt(parsed.measurement===measurement&&parsed.reportData.length===64&&timingSafeEqual(parsed.reportData,expected),'Hardware measurement or challenge/key binding mismatch');
 return true
}
