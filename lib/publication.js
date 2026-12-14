// A publication is an explicit wallet decision, separate from the engraving transaction.
export const signatureOK = s => typeof s === 'string' && /^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(s);
export const ownerOK = s => typeof s === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);
export const categories = ['artifact','source','identity','app','game'];
export function publicationMessage({owner,signature,category,previous='',expires}) {
  return ['iNGRAiVE archive publication v1','Domain: ingraive.tech','Network: Solana mainnet', 'Owner: '+owner,'Manifest: '+signature,'Category: '+category,'Previous: '+previous,'Expires: '+expires,'I consent to listing this engraving publicly.'].join('\n');
}
export function validatePublication(p, now=Date.now()) {
  if (!p || !ownerOK(p.owner) || !signatureOK(p.signature) || !categories.includes(p.category)
    || typeof p.previous!=='string' || (p.previous && (!signatureOK(p.previous) || p.previous===p.signature))
    || !Number.isSafeInteger(p.expires) || p.expires<now || p.expires>now+300000)
    throw Error('Invalid or expired publication request');
  if (p.previous && p.category!=='source') throw Error('Only source revisions support predecessors');
  return p;
}
