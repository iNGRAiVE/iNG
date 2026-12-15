export const MAINNET='5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
export const DBC='dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN';
export const SOL='So11111111111111111111111111111111111111112';
export const ORIGIN_DRAFT='ig-genesis-origin-v1';
const utf8=new TextEncoder();
export function lamports(s){if(typeof s!=='string'||! /^(?:0|[1-9]\d{0,5})(?:\.\d{1,9})?$/.test(s))throw Error('Use a SOL amount with at most 9 decimal places');const [a,b='']=s.split('.');return BigInt(a)*1000000000n+BigInt(b.padEnd(9,'0'))}
export function validateLaunch(p){
 const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
 const str=(x,n)=>typeof x==='string'&&x===x.trim()&&utf8.encode(x).length>0&&utf8.encode(x).length<=n&&!/[\x00-\x1f\x7f]/.test(x);
 if(!p||!str(p.name,32)||!str(p.symbol,10)||! /^[A-Za-z0-9]+$/.test(p.symbol)||!str(p.uri,200)||!int(p.supply,1000000,1000000000)||!int(p.feeBps,25,500)||!int(p.threshold,10,1000)||!int(p.migrationPercent,10,40)||!int(p.slippageBps,1,300))throw Error('Invalid token or curve parameters');
 const u=new URL(p.uri);if(u.protocol!=='https:'||u.username||u.password)throw Error('Metadata must be a public HTTPS URI');
 const buy=lamports(p.firstBuy);if(buy>10000000000n||buy>=BigInt(p.threshold)*1000000000n)throw Error('First buy must be 0–10 SOL and below graduation threshold');
 return {...p,firstBuyLamports:buy.toString()};
}
export function curveParams(p){p=validateLaunch(p);return {token:{tokenType:0,tokenBaseDecimal:6,tokenQuoteDecimal:9,tokenAuthorityOption:1,totalTokenSupply:p.supply,leftover:0},fee:{baseFeeParams:{baseFeeMode:0,feeSchedulerParam:{startingFeeBps:p.feeBps,endingFeeBps:p.feeBps,numberOfPeriod:0,totalDuration:0}},dynamicFeeEnabled:false,collectFeeMode:0,creatorTradingFeePercentage:100,poolCreationFee:0,enableFirstSwapWithMinFee:false},migration:{migrationOption:1,migrationFeeOption:2,migrationFee:{feePercentage:0,creatorFeePercentage:0}},liquidityDistribution:{partnerLiquidityPercentage:0,partnerPermanentLockedLiquidityPercentage:0,creatorLiquidityPercentage:0,creatorPermanentLockedLiquidityPercentage:100},lockedVesting:{totalLockedVestingAmount:0,numberOfVestingPeriod:0,cliffUnlockAmount:0,totalVestingDuration:0,cliffDurationFromMigrationTime:0},activationType:1,percentageSupplyOnMigration:p.migrationPercent,migrationQuoteThreshold:p.threshold}}
export function base58(bytes){const a='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';let n=0n;for(const b of bytes)n=(n<<8n)+BigInt(b);let s='';while(n){s=a[Number(n%58n)]+s;n/=58n}for(const b of bytes){if(b!==0)break;s='1'+s}return s}
export function sameBytes(a,b){return a.length===b.length&&a.every((x,i)=>x===b[i])}
