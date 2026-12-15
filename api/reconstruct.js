// A read-only proof endpoint for IG2 and IG3. The bytes are reconstructed, not cached in the database.
import { verifyEngraving } from '../lib/chain.js';
import { signatureOK } from '../lib/publication.js';
export const config={maxDuration:60};
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='GET')return res.status(405).json({error:'GET required'});
  if(!signatureOK(req.query.signature))return res.status(400).json({error:'Invalid manifest signature'});
  try{
    const r=await verifyEngraving(req.query.signature);
    return res.status(200).json({signature:req.query.signature,owner:r.payer,hash:r.hash,name:r.name,mime:r.mime,flags:r.flags,storedBytes:r.data.length,data:Buffer.from(r.data).toString('base64'),version:r.version,verified:true});
  }catch{return res.status(422).json({error:'Could not reconstruct a finalized IG2/IG3 engraving'});}
}
