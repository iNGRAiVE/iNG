// Node 22+ standalone reader. Credentials belong in your local environment.
import {readFile,writeFile} from 'node:fs/promises';
import {createReader,recover,decodeStored,parsePackage} from '../lib/phantom.js';
try{
 const [ref,output,packagePath]=process.argv.slice(2);
 if(!ref||!output)throw Error('Usage: node phantom-cli.mjs MANIFEST_OR_PACKAGE.json OUTPUT [NEW_PACKAGE.json]');
 const rpc=(process.env.PHANTOM_RPC||'https://api.mainnet-beta.solana.com').split(',').map(x=>x.trim()).filter(Boolean);
 let memory=null;if(ref.endsWith('.json')){const file=await readFile(ref);if(file.length>16384)throw Error('Package too large');memory=parsePackage(JSON.parse(file.toString('utf8')))}
 const r=await recover(createReader(rpc),{manifest:ref,memory});
 const data=process.env.PHANTOM_STORED==='1'?r.data:await decodeStored(r,process.env.PHANTOM_PASSPHRASE||'');
 await writeFile(output,data,{flag:'wx',mode:0o600});if(packagePath)await writeFile(packagePath,JSON.stringify(r.package,null,2),{flag:'wx',mode:0o600});
 console.log(JSON.stringify({verified:true,sha256:r.hash,protocol:'IG'+r.version,bytes:data.length,elapsedMs:r.elapsedMs,stats:r.stats},null,2));
}catch(e){console.error(e.message);process.exitCode=1}
