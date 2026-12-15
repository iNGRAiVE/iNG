// Bundle a local three-file project for wallet-authorized engraving, without sending network requests.
import fs from 'node:fs/promises';import path from 'node:path';import {packProject} from '../forge/pack.js';
const dir=process.argv[2];if(!dir)throw Error('Usage: npm run pack -- path/to/project output.html');
const html=await fs.readFile(path.join(dir,'index.html'),'utf8');const optional=async name=>fs.readFile(path.join(dir,name),'utf8').catch(e=>{if(e.code==='ENOENT')return '';throw e});const p=packProject({html,css:await optional('style.css'),js:await optional('script.js')});await fs.writeFile(process.argv[3]||'engraving.html',p.source,{flag:'wx'});console.log(p.bytes+' raw bytes; ready for Persistence Studio');
