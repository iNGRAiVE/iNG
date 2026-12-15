import {Connection,PublicKey} from '@solana/web3.js';
import {unpackAccount,unpackMint,TOKEN_PROGRAM_ID} from '@solana/spl-token';
import {DynamicBondingCurveClient,buildCurve,deriveDbcPoolAddress} from '@meteora-ag/dynamic-bonding-curve-sdk';
import BN from 'bn.js';
import {Buffer} from 'buffer';
import {MAINNET,DBC,SOL,validateLaunch,curveParams} from '../lib/genesis.js';
import {PROGRAM,LOADER,derive,fingerprint,decodeVault,verifyPossession,createVaultIx,TOKEN,ATA} from '../lib/aegis.js';
export const config={maxDuration:60};
const pk=x=>new PublicKey(x);
const fromHex=(x,n)=>{if(typeof x!=='string'||x.length!==n*2||!/^[0-9a-f]+$/.test(x))throw Error('Invalid hex field');return Buffer.from(x,'hex')};
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');if(!['GET','POST'].includes(req.method))return res.status(405).json({error:'GET or POST required'});
 try{
 const conn=new Connection(process.env.SOLANA_RPC_URL||'https://api.mainnet-beta.solana.com','finalized');const genesis=await conn.getGenesisHash();if(genesis!==MAINNET)throw Error('Mainnet required');
 const program=await conn.getAccountInfo(pk(PROGRAM),'finalized'),pdKey=PublicKey.findProgramAddressSync([pk(PROGRAM).toBuffer()],pk(LOADER))[0],pd=await conn.getAccountInfo(pdKey,'finalized'),state=fingerprint(program,pd,genesis);
 const status={schema:'ingraive/aegis-v1',network:'solana-mainnet',...state,checkedAt:new Date().toISOString(),publicExecution:false,independentAudit:false,mainnetWithdrawalVerified:false};
 if(req.method==='GET'){
 if(!req.query.mint&&!req.query.creator)return res.json(status);
 const mint=pk(req.query.mint),creator=pk(req.query.creator),{vault,escrow,destination}=derive(mint,creator);
 const addresses={vault:vault.toBase58(),escrow:escrow.toBase58(),destination:destination.toBase58()};
 const a=await conn.getAccountInfo(vault,'finalized');if(!a)return res.json({...status,...addresses,mint:mint.toBase58(),creator:creator.toBase58(),found:false});
 if(!a.owner.equals(pk(PROGRAM))||!state.bytecodeMatches)throw Error('Vault owner or program fingerprint mismatch');
 const v=decodeVault(a.data,vault),[mi,ei,di]=await conn.getMultipleAccountsInfo([mint,escrow,pk(v.destination)],'finalized');
 if(v.mint!==mint.toBase58()||v.creator!==creator.toBase58())throw Error('Vault identity mismatch');
 const m=unpackMint(mint,mi,TOKEN_PROGRAM_ID),e=unpackAccount(escrow,ei,TOKEN_PROGRAM_ID);
 if(m.freezeAuthority||m.decimals!==v.decimals||!e.owner.equals(vault)||!e.mint.equals(mint)||e.delegate||e.closeAuthority||e.isFrozen)throw Error('Escrow custody mismatch');
 if(di){const d=unpackAccount(pk(v.destination),di,TOKEN_PROGRAM_ID);if(!d.owner.equals(pk(v.destinationOwner))||!d.mint.equals(mint))throw Error('Destination mismatch')}
 return res.json({...status,...v,...addresses,destination:v.destination,found:true,escrowBaseUnits:e.amount.toString(),destinationExists:!!di});
 }
 if(!state.bytecodeMatches)throw Error('Program fingerprint mismatch');
 if(!req.body||JSON.stringify(req.body).length>11000)throw Error('Invalid request');
 const {launch,payer,config,mint,root,publicSeed,proof}=req.body,p=validateLaunch(launch),creator=pk(payer),configKey=pk(config),baseMint=pk(mint),r=fromHex(root,32),s=fromHex(publicSeed,32),pr=fromHex(proof,2404);
 verifyPossession(creator,baseMint,r,s,pr);
 if(new Set([payer,config,mint]).size!==3||BigInt(p.firstBuyLamports)<=0n)throw Error('Distinct accounts and a positive first buy required');
 const {vault,escrow}=derive(baseMint,creator);const accounts=await conn.getMultipleAccountsInfo([configKey,baseMint,vault,escrow],'finalized');if(accounts.some(Boolean))throw Error('One or more launch accounts already exist');
 const dbc=await conn.getAccountInfo(pk(DBC),'finalized');if(!dbc?.executable)throw Error('Meteora program unavailable');
 const client=new DynamicBondingCurveClient(conn,'finalized'),curve=buildCurve(curveParams(p)),amount=new BN(p.firstBuyLamports),quoteMint=pk(SOL),q=client.pool.getQuoteFromInputAmount({config:curve,swapBaseForQuote:false,amountIn:amount,slippageBps:p.slippageBps});
 if(q.minimumAmountOut.lte(new BN(0)))throw Error('Minimum output must be positive');
 const txs=await client.partner.createConfigAndPoolWithFirstBuy({...curve,payer:creator,config:configKey,feeClaimer:creator,leftoverReceiver:creator,quoteMint,preCreatePoolParam:{baseMint,name:p.name,symbol:p.symbol,uri:p.uri,poolCreator:creator},firstBuyParam:{buyer:creator,receiver:vault,buyAmount:amount,minimumAmountOut:q.minimumAmountOut,referralTokenAccount:null}});
 const poolTx=txs.createPoolWithFirstBuyTx,ixs=poolTx.instructions,creatorAta=derive(baseMint,creator).destination;
 if(!ixs.some(i=>i.programId.equals(pk(ATA))&&i.keys[1]?.pubkey.equals(escrow)&&i.keys[2]?.pubkey.equals(vault)&&i.keys[5]?.pubkey.equals(pk(TOKEN)))||ixs.some(i=>i.keys.some(k=>k.pubkey.equals(creatorAta))))throw Error('First buy receiver is not exclusively the escrow');
 poolTx.add(createVaultIx({creator,mint:baseMint,root:r,seed:s,minOut:q.minimumAmountOut.toString()}));
 const bh=await conn.getLatestBlockhash('confirmed');
 const pack=(tx,signer)=>{tx.feePayer=creator;tx.recentBlockhash=bh.blockhash;const msg=tx.compileMessage(),keys=msg.accountKeys.slice(0,msg.header.numRequiredSignatures).map(k=>k.toBase58()).sort();if(keys.join(',')!==[creator.toBase58(),signer.toBase58()].sort().join(','))throw Error('Unexpected signers');const raw=tx.serialize({requireAllSignatures:false,verifySignatures:false});if(raw.length>1232)throw Error('Transaction exceeds packet limit');return {bytes:raw.length,base64:raw.toString('base64')}};
 const configTx=pack(txs.createConfigTx,configKey),pool=pack(poolTx,baseMint);
 // No signature, send or deposit route. Return unsigned construction for engineering inspection.
 return res.json({...status,mode:'unsigned-construction',vault:vault.toBase58(),escrow:escrow.toBase58(),pool:deriveDbcPoolAddress(quoteMint,baseMint,configKey).toBase58(),minimumBaseUnits:q.minimumAmountOut.toString(),outputBaseUnits:q.outputAmount.toString(),configTx,poolTx:pool,lastValidBlockHeight:bh.lastValidBlockHeight});
 }catch(e){return res.status(422).json({error:String(e?.message||'Request failed').replace(/https?:\/\/\S+/g,'[redacted]').slice(0,240)})}
}
