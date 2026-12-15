// Observations, never a trust or safety score.
export function tokenDelta(tx,mint,match){
 if(!tx?.meta||tx.meta.err||!Array.isArray(tx.meta.preTokenBalances)||!Array.isArray(tx.meta.postTokenBalances))return null;
 const pre=new Map(),post=new Map();for(const [rows,map] of [[tx.meta.preTokenBalances,pre],[tx.meta.postTokenBalances,post]])for(const b of rows){if(b.mint===mint&&Number.isInteger(b.accountIndex))map.set(b.accountIndex,b)}
 let delta=0n,found=false;const keys=tx.transaction?.message?.accountKeys||[];
 for(const i of new Set([...pre.keys(),...post.keys()])){const a=pre.get(i),b=post.get(i),key=keys[i]?.pubkey?.toBase58?.()??String(keys[i]?.pubkey??keys[i]??'');if(!match(a,b,key))continue;if(a&&b&&a.owner!==b.owner)return null;const x=a?.uiTokenAmount?.amount??'0',y=b?.uiTokenAmount?.amount??'0';if(!/^\d+$/.test(x)||!/^\d+$/.test(y))return null;delta+=BigInt(y)-BigInt(x);found=true}
 return found?delta.toString():null;
}
export const ownerDelta=(tx,mint,owner)=>tokenDelta(tx,mint,(a,b)=>(a?.owner??b?.owner)===owner);
export const accountDelta=(tx,mint,account)=>tokenDelta(tx,mint,(_a,_b,k)=>k===account);
export function changes(a,b){if(!a||!b||a.mint!==b.mint)return [];const rows=[];const add=(label,old,value,unit)=>{if(old!==null&&old!==undefined&&value!==null&&value!==undefined&&old!==value)rows.push({label,previous:old,current:value,unit})};
 if(a.chain&&b.chain){for(const k of ['mintAuthority','freezeAuthority'])if(a.chain[k]!==b.chain[k])rows.push({label:k,previous:a.chain[k]??'none',current:b.chain[k]??'none',unit:'address'});add('Supply',a.chain.supply,b.chain.supply,'base units')}
 add('Top account concentration',a.topAccountShare,b.topAccountShare,'%');add('Provider liquidity',a.market?.liquidity,b.market?.liquidity,'USD');add('Creator token balance',a.creator?.balance,b.creator?.balance,'base units');
 if(a.curve?.found&&b.curve?.found&&a.curve.pool===b.curve.pool){add('Curve quote reserve',a.curve.quoteReserve,b.curve.quoteReserve,'quote base units');add('Migration state',a.curve.isMigrated,b.curve.isMigrated,'boolean')}
 if(a.custody?.found&&b.custody?.found&&a.custody.vault===b.custody.vault){add('AEGIS escrow balance',a.custody.escrowBaseUnits,b.custody.escrowBaseUnits,'base units');add('Remaining signing leaves',a.custody.remainingLeaves,b.custody.remainingLeaves,'leaves')}
 add('AEGIS bytecode fingerprint match',a.custody?.bytecodeMatches,b.custody?.bytecodeMatches,'boolean');return rows}
