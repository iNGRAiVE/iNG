import {schema,db,origin,session,limit,challenge,signIn,signOut} from '../lib/mnemosyne.js';
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');res.setHeader('Vary','Cookie');
 try{
 if(req.method==='GET'){
  if(req.query?.op==='health'){await schema();await db().query('SELECT 1');return res.json({version:'5.4',database:'connected',network:'solana-mainnet',privateMemory:true})}
  const wallet=await session(req);if(!wallet)return res.json({wallet:null,records:[]});
  const q=db(),target=typeof req.query?.target==='string'?req.query.target.slice(0,44):'';
  const rows=await q.query('SELECT id,mode,target,context,question,answer,source,model_status,observed_at,created_at FROM mnemosyne_records WHERE wallet=$1 AND ($2=\'\' OR target=$2) ORDER BY created_at DESC LIMIT 100',[wallet,target]);
  const counts=await q.query('SELECT count(*)::int AS records,count(DISTINCT NULLIF(target,\'\'))::int AS targets FROM mnemosyne_records WHERE wallet=$1',[wallet]);
  if(req.query?.id){if(!/^[a-f0-9-]{36}$/i.test(req.query.id))return res.status(400).json({error:'Invalid record'});const d=await q.query('SELECT * FROM mnemosyne_records WHERE wallet=$1 AND id=$2::uuid',[wallet,req.query.id]);if(!d.length)return res.status(404).json({error:'Record not found'});return res.json({wallet,record:d[0]})}
  return res.json({wallet,records:rows,totals:counts[0]});
 }
 if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
 const o=origin(req);if(!o)return res.status(403).json({error:'Use the official iNGRAiVE domain'});
 const b=req.body||{};if(JSON.stringify(b).length>3000)return res.status(400).json({error:'Request too large'});
 if(!await limit(req))return res.status(429).json({error:'Rate limit reached'});
 if(b.op==='challenge')return res.json(await challenge(b.wallet,o));
 if(b.op==='verify'){const wallet=await signIn(req,res,b,o);return wallet?res.json({wallet}):res.status(401).json({error:'Invalid or expired signature challenge'})}
 if(b.op==='logout'){await signOut(req,res);return res.json({ok:true})}
 const wallet=await session(req);if(!wallet)return res.status(401).json({error:'Sign in with Phantom'});
 if(b.op==='delete'&&typeof b.id==='string'&&/^[a-f0-9-]{36}$/i.test(b.id)){await db().query('DELETE FROM mnemosyne_records WHERE wallet=$1 AND id=$2::uuid',[wallet,b.id]);return res.json({ok:true})}
 if(b.op==='clear'&&b.confirm===true){await db().query('DELETE FROM mnemosyne_records WHERE wallet=$1',[wallet]);return res.json({ok:true})}
 return res.status(400).json({error:'Unknown operation'});
 }catch{return res.status(503).json({error:'Memory service unavailable. No simulated records.'})}
}
