import {build} from 'esbuild';
await build({bundle:true,minify:true,platform:'browser',target:'es2022',format:'esm',entryPoints:['lib/aletheia.js'],outfile:'dist/aletheia-sdk.mjs',define:{global:'globalThis'},legalComments:'inline'});
console.log('ALETHEIA standalone verification SDK built');