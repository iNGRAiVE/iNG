import {build} from 'esbuild';
import {readFile,writeFile} from 'node:fs/promises';
const opts={bundle:true,minify:true,target:'es2022',platform:'browser',legalComments:'inline',define:{global:'globalThis'}};
const r=await build({...opts,entryPoints:['afterlife/recovery-entry.js'],format:'iife',write:false});
const script=r.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
const template=await readFile('afterlife/recovery-template.html','utf8'),css=await readFile('public/afterlife.css','utf8');
await writeFile('dist/afterlife-recovery.html',template.replace('__CSS__',()=>css).replace('__BUNDLE__',()=>script));
await build({...opts,entryPoints:['lib/afterlife.js'],format:'esm',outfile:'dist/afterlife-sdk.mjs'});
console.log('AFTERLIFE independent recovery client and SDK built');