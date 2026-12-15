// Build locally; the wallet and mainnet write remain in Persistence Studio.
import {layout} from './lib/ig3.js';
import {packProject,projectName,DRAFT_KEY} from './forge/pack.js';
import {runIsolated} from './runtime/isolation.js';
import {signatureOK} from './lib/publication.js';
const $=id=>document.getElementById(id);
const templates={
 portfolio:{html:'<main><h1>My digital memory_</h1><p>A tiny page made to be recovered.</p></main>',css:'body{background:#081008;color:#b8f89b;font:18px monospace;padding:30px}h1{font-size:36px}',js:''},
 counter:{html:'<h1>Signal counter_</h1><button id="count">0</button>',css:'body{background:#081008;color:#b8f89b;font:20px monospace;padding:24px}button{font:inherit;padding:18px}',js:"let n=0;const b=document.getElementById('count');b.onclick=()=>b.textContent=++n;"},
 game:{html:'<h1>FRAGMENT//CLICKER_</h1><p id="score">Fragments: 0</p><button id="fragment">◆ COLLECT</button>',css:'body{background:#050a05;color:#b8f89b;font:18px monospace;text-align:center;padding:30px}button{font:inherit;background:#173317;color:#b8f89b;padding:25px;border:1px solid}',js:"let n=0;document.getElementById('fragment').onclick=()=>document.getElementById('score').textContent='Fragments: '+ ++n;"}
};
function pack(){return packProject({html:$('html').value,css:$('css').value,js:$('js').value})}
let generation=0;
async function measure(){const g=++generation;try{const p=pack();let stored=p.bytes;try{const b=new Blob([p.source]);const z=await new Response(b.stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();stored=Math.min(stored,z.byteLength)}catch{}if(g===generation)$('size').textContent=p.bytes+' / 65536 raw bytes · '+stored+' estimated stored bytes · '+layout(stored).total+' estimated transactions (unencrypted)';}catch(e){if(g===generation)$('size').textContent=e.message}}
for(const id of ['html','css','js'])$(id).addEventListener('input',measure);
function load(){const t=templates[$('template').value];for(const k of ['html','css','js'])$(k).value=t[k];$('frame').replaceChildren();measure()}
$('load').onclick=()=>{if(confirm('Replace editor contents with this template?'))load()};load();
function action(id,fn){$(id).onclick=async()=>{try{await fn()}catch(e){$('size').textContent=e.message}}}
action('preview',()=>{if(confirm('Preview this code in a restricted frame?'))runIsolated($('frame'),pack().source)});
$('stop').onclick=()=>$('frame').replaceChildren();
action('download',()=>{const url=URL.createObjectURL(new Blob([pack().source],{type:'text/html'}));const a=document.createElement('a');a.href=url;a.download=projectName($('name').value);a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});
action('engrave',()=>{const p=pack();sessionStorage.setItem(DRAFT_KEY,JSON.stringify({name:projectName($('name').value),source:p.source}));location.href='/studio.html?forge=1#create'});
function share(){const ref=$('ref').value.trim();if(!signatureOK(ref))throw Error('Enter a valid manifest signature');return location.origin+'/network.html?ref='+encodeURIComponent(ref)+'#signal'}
$('open').onclick=()=>{try{location.href=share()}catch(e){$('share').textContent=e.message}};
$('copy').onclick=async()=>{try{const s=share();$('share').textContent=s;try{await navigator.clipboard.writeText(s)}catch{}}catch(e){$('share').textContent=e.message}};
async function list(category,id){const el=$(id);el.textContent='Loading verified index…';try{const r=await fetch('/api/memory-index?category='+category);const j=await r.json();if(!r.ok)throw Error(j.error||'Index unavailable');el.replaceChildren();if(!j.records.length)el.textContent='No public '+category+' records yet. Publish your first engraving.';for(const item of j.records){const box=document.createElement('article');box.className='record';const h=document.createElement('h3');h.textContent=item.name||'Untitled';const info=document.createElement('small');info.textContent=item.owner+' / '+item.stored_bytes+' stored bytes';const a=document.createElement('a');a.href='/network.html?ref='+encodeURIComponent(item.signature)+'#signal';a.textContent='VERIFY & RECOVER ↗';box.append(h,info,a);el.append(box)}}catch(e){el.textContent=e.message}}
$('apps').onclick=()=>list('app','applist');$('games').onclick=()=>list('game','gamelist');list('app','applist');list('game','gamelist');
