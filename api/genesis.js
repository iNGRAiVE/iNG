import {Connection,PublicKey} from '@solana/web3.js';
import {DynamicBondingCurveClient,buildCurve,deriveDbcPoolAddress} from '@meteora-ag/dynamic-bonding-curve-sdk';
import BN from 'bn.js';
import {MAINNET,DBC,SOL,validateLaunch,curveParams} from '../lib/genesis.js';
export const config={maxDuration:60};
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(!['GET','POST'].includes(req.method))return res.status(405).json({error:'GET or POST required'});
 const endpoint=process.env.SOLANA_RPC_URL||(process.env.VERCEL_ENV==='preview'?'https://api.mainnet-beta.solana.com':null);if(!endpoint)return res.status(503).json({error:'Mainnet RPC not configured'});
 try{
 const conn=new Connection(endpoint,'confirmed');
 if(await conn.getGenesisHash()!==MAINNET)throw Error('Mainnet required');
 const program=await conn.getAccountInfo(new PublicKey(DBC),'finalized');if(!program?.executable)throw Error('DBC program unavailable');
 const client=new DynamicBondingCurveClient(conn,'finalized');
 if(req.method==='GET'){
  if(!req.query.mint)return res.json({mainnet:true,program:DBC,sdk:'2.0.0',mode:'unsigned transaction preparation'});
  const mint=new PublicKey(req.query.mint);const p=await client.state.getPoolByBaseMint(mint);
  if(!p)return res.json({mainnet:true,found:false,mint:mint.toBase58()});
  const a=p.account.poolState??p.account,c=await client.state.getPoolConfig(a.config);if(!c||!a.baseMint.equals(mint))throw Error('DBC identity mismatch');
  return res.json({mainnet:true,found:true,pool:p.publicKey.toBase58(),mint:mint.toBase58(),creator:a.creator.toBase58(),config:a.config.toBase58(),quoteMint:c.quoteMint.toBase58(),quoteReserve:a.quoteReserve.toString(),migrationThreshold:c.migrationQuoteThreshold.toString(),progress:await client.state.getPoolQuoteTokenCurveProgress(p.publicKey),migrationOption:c.migrationOption,isMigrated:a.isMigrated===undefined?null:Boolean(a.isMigrated)});
 }
 if(!req.body||JSON.stringify(req.body).length>5000)return res.status(400).json({error:'Invalid request'});
 const p=validateLaunch(req.body.launch);const payer=new PublicKey(req.body.payer),configKey=new PublicKey(req.body.config),baseMint=new PublicKey(req.body.mint),quoteMint=new PublicKey(SOL);
 if(new Set([payer,configKey,baseMint].map(x=>x.toBase58())).size!==3)throw Error('Distinct keys required');
 if(await conn.getAccountInfo(configKey)||await conn.getAccountInfo(baseMint))throw Error('Config or mint already exists; inspect existing launch');
 const curve=buildCurve(curveParams(p)),amount=new BN(p.firstBuyLamports);
 const q=amount.isZero()?null:client.pool.getQuoteFromInputAmount({config:curve,swapBaseForQuote:false,amountIn:amount,slippageBps:p.slippageBps});
 if(q&&q.minimumAmountOut.lte(new BN(0)))throw Error('Minimum output must be positive');
 const txs=await client.partner.createConfigAndPoolWithFirstBuy({...curve,payer,config:configKey,feeClaimer:payer,leftoverReceiver:payer,quoteMint,preCreatePoolParam:{baseMint,name:p.name,symbol:p.symbol,uri:p.uri,poolCreator:payer},...(q?{firstBuyParam:{buyer:payer,buyAmount:amount,minimumAmountOut:q.minimumAmountOut,referralTokenAccount:null}}:{})});
 const bh=await conn.getLatestBlockhash('confirmed');
 const pack=tx=>{tx.feePayer=payer;tx.recentBlockhash=bh.blockhash;return tx.serialize({requireAllSignatures:false,verifySignatures:false}).toString('base64')};
 return res.json({mainnet:true,configTx:pack(txs.createConfigTx),poolTx:pack(txs.createPoolWithFirstBuyTx),pool:deriveDbcPoolAddress(quoteMint,baseMint,configKey).toBase58(),quote:q?{output:q.outputAmount.toString(),minimum:q.minimumAmountOut.toString()}:null,threshold:curve.migrationQuoteThreshold.toString()});
 }catch(e){const message=String(e?.message||'Request failed').replace(/https?:\/\/\S+/g,'[redacted]').slice(0,220);return res.status(422).json({error:message})}
}
