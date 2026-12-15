// Public discovery is opt-in. Never store private keys, passphrases or artifact bytes here.
import { neon } from '@neondatabase/serverless';
import { createPublicKey, verify } from 'node:crypto';
import { publicationMessage, validatePublication, signatureOK, ownerOK, categories, ownerBytes } from '../lib/publication.js';
import { verifyEngraving } from '../lib/chain.js';
export const config={maxDuration:60};
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if(!['GET','POST'].includes(req.method)) return res.status(405).json({error:'GET or POST required'});
  if(!process.env.INGRAIVE_ARCHIVE_DATABASE_URL) return res.status(503).json({error:'Archive database not configured'});
  const sql=neon(process.env.INGRAIVE_ARCHIVE_DATABASE_URL);
  try {
    if(req.method==='GET') {
      const q=typeof req.query.q==='string'?req.query.q.trim().slice(0,100):'';
      const category=categories.includes(req.query.category)?req.query.category:'';
      const owner=typeof req.query.owner==='string'?req.query.owner:'';
      if(owner&&!ownerOK(owner)) return res.status(400).json({error:'Invalid owner'});
      const before=typeof req.query.before==='string'?req.query.before:'';
      if(before&&!Number.isFinite(Date.parse(before))) return res.status(400).json({error:'Invalid cursor'});
      const records=await sql`SELECT signature,owner,digest,name,mime,flags,stored_bytes,category,previous,created_at
        FROM engravings WHERE (${q}='' OR strpos(lower(name),lower(${q}))>0 OR signature=${q} OR owner=${q} OR digest=${q})
        AND (${category}='' OR category=${category}) AND (${owner}='' OR owner=${owner})
        AND (${before}='' OR created_at<COALESCE(NULLIF(${before},'')::timestamptz,'infinity'::timestamptz))
        ORDER BY created_at DESC,signature DESC LIMIT 50`;
      return res.status(200).json({records,scope:'opt-in IG2/IG3 records verified at publication; reverify on recovery',next:records.length===50?records[49].created_at:null});
    }
    const p=req.body;
    try {
      validatePublication(p);
      if(typeof p.proof!=='string'||p.proof.length>100) throw Error();
      const proof=Buffer.from(p.proof,'base64');
      if(proof.length!==64) throw Error();
      const raw=ownerBytes(p.owner);
      const key=createPublicKey({key:Buffer.concat([Buffer.from('302a300506032b6570032100','hex'),Buffer.from(raw)]),format:'der',type:'spki'});
      if(!verify(null,Buffer.from(publicationMessage(p)),key,proof)) throw Error();
    } catch {return res.status(400).json({error:'Invalid wallet publication authorization'});}
    const existing=await sql`SELECT signature FROM engravings WHERE signature=${p.signature}`;
    if(existing.length) return res.status(409).json({error:'Manifest already indexed'});
    if(p.previous) {
      const prev=await sql`SELECT owner,category FROM engravings WHERE signature=${p.previous}`;
      if(!prev.length||prev[0].owner!==p.owner||prev[0].category!=='source') return res.status(400).json({error:'Previous source must belong to the same wallet'});
    }
    let r;
    try {r=await verifyEngraving(p.signature);} catch {return res.status(422).json({error:'Finalized engraving verification failed or archival RPC unavailable'});}
    if(r.data.length>16428)return res.status(422).json({error:'Public index currently supports 16,428 stored bytes; share the direct manifest recovery link instead'});
    if(r.payer!==p.owner) return res.status(403).json({error:'Only the engraving signer may publish'});
    if(r.flags.includes('e')&&p.category!=='artifact') return res.status(400).json({error:'Encrypted records can only be indexed as artifacts'});
    await sql`INSERT INTO engravings(signature,owner,digest,name,mime,flags,stored_bytes,category,previous)
      VALUES(${p.signature},${r.payer},${r.hash},${r.name},${r.mime},${r.flags},${r.data.length},${p.category},${p.previous||null})
      ON CONFLICT(signature) DO NOTHING`;
    return res.status(201).json({signature:p.signature,verified:true});
  } catch {return res.status(503).json({error:'Archive service unavailable'});}
}
