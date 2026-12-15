// Ship one portable HTML reader and two standalone JavaScript distributions.
import {build} from 'esbuild';
import {readFile,writeFile,copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const opts={bundle:true,minify:true,target:'es2022',legalComments:'inline',define:{global:'globalThis'}};
const result=await build({...opts,entryPoints:['phantom/client.js'],platform:'browser',format:'iife',write:false});
const script=result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
const hash=createHash('sha256').update(script).digest('base64');
const html=(await readFile('phantom/template.html','utf8')).replace('__HASH__',hash).replace('__BUNDLE__',()=>script);
await writeFile('dist/phantom.html',html);
await build({...opts,entryPoints:['lib/phantom.js'],platform:'browser',format:'esm',outfile:'dist/phantom-sdk.mjs'});
await build({...opts,entryPoints:['phantom/cli.js'],platform:'node',format:'esm',outfile:'dist/phantom-cli.mjs'});
await copyFile('public/phantom-spec.txt','dist/phantom-spec.txt');
console.log('PHANTOM: standalone HTML, SDK and Node CLI built');
