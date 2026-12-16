import {build} from 'esbuild';
await build({bundle:true,minify:true,platform:'browser',target:'es2022',format:'esm',entryPoints:['lib/origin.js'],outfile:'dist/origin-sdk.mjs',define:{global:'globalThis'},legalComments:'inline'});
console.log('ORIGIN standalone SDK built');