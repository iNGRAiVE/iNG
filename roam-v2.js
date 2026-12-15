import * as T from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {nodes,chapters,neighbors,route,moveAlong,STEP} from './roam-story.js';
const $=id=>document.getElementById(id);
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let renderer;try{renderer=new T.WebGLRenderer({canvas:$('world'),antialias:true,alpha:false,powerPreference:'high-performance'})}catch(err){const old=$('world'),fresh=old.cloneNode();old.replaceWith(fresh);$('notice').textContent='WEBGL UNAVAILABLE · COMPATIBILITY MODE';$('hero-figure').hidden=true;$('advance').hidden=true;document.querySelector('[data-panel="chapters"]').hidden=true;const legacy=document.createElement('script');legacy.type='module';legacy.src='/roam.js';document.body.append(legacy);}
if(renderer)boot();
function boot(){
const scene=new T.Scene();scene.background=new T.Color(0x030805);scene.fog=new T.FogExp2(0x07180c,.0065);const camera=new T.PerspectiveCamera(66,innerWidth/innerHeight,.1,450);
renderer.setPixelRatio(Math.min(devicePixelRatio,innerWidth<800?1.3:1.7));renderer.setSize(innerWidth,innerHeight);renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
const composer=new EffectComposer(renderer);composer.addPass(new RenderPass(scene,camera));const bloom=new UnrealBloomPass(new T.Vector2(innerWidth,innerHeight),.65,.42,.82);composer.addPass(bloom);composer.addPass(new OutputPass());
const hemi=new T.HemisphereLight(0xc4f2c3,0x23362a,1.65);scene.add(hemi);const light=new T.DirectionalLight(0xc4f8bb,2.4);light.position.set(40,80,-30);scene.add(light);
let seed=439;const rng=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
const box=new T.BoxGeometry(1,1,1),obj=new T.Object3D(),buildingMat=new T.MeshStandardMaterial({color:0x2a3b30,roughness:.64,metalness:.38,flatShading:true}),darkMat=new T.MeshStandardMaterial({color:0x08110d,roughness:.5,metalness:.55}),trimMat=new T.MeshStandardMaterial({color:0x436247,roughness:.53,metalness:.55}),glassMat=new T.MeshStandardMaterial({color:0x1b3024,roughness:.27,metalness:.78}),neon=new T.MeshBasicMaterial({color:new T.Color().setRGB(.62,2.4,.24),toneMapped:false}),dimNeon=new T.MeshBasicMaterial({color:0x345d30}),groundMat=new T.MeshStandardMaterial({color:0x0b1510,roughness:.27,metalness:.72});
function mesh(geo,mat,x,y,z,sx=1,sy=1,sz=1,parent=scene){let m=new T.Mesh(geo,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);parent.add(m);return m}
const ground=mesh(new T.PlaneGeometry(300,300),groundMat,0,-.06,0);ground.rotation.x=-Math.PI/2;
const grid=new T.GridHelper(300,100,0x214b27,0x15351e);grid.position.y=.015;scene.add(grid);
const blocks=[],windows=[],edges=[],roadGlow=[],buildingBounds=[];
function add(arr,x,y,z,sx,sy,sz){arr.push([x,y,z,sx,sy,sz])}
for(let zi=-4;zi<4;zi++)for(let xi=-4;xi<4;xi++){
 let x=(xi+.5)*STEP,z=(zi+.5)*STEP,w=12+rng()*5,d=12+rng()*5,h=28+rng()*65;
 buildingBounds.push({x,z,w:w+2,d:d+2,h:h+24});
 add(blocks,x,h/2,z,w,h,d);add(blocks,x,h+4,z,w*.75,8,d*.75);add(blocks,x,h+9,z,w*.38,3,d*.42);
 mesh(box,darkMat,x,.45,z,w+2,.9,d+2);
 mesh(box,glassMat,x,h*.50,z-d/2-.05,w*.72,h*.86,.14);
 mesh(box,glassMat,x+w/2+.05,h*.5,z,.14,h*.86,d*.7);
 for(let side of [-1,1]){for(let k=-2;k<=2;k++){let fx=x+k*w/6,fz=z+k*d/6;for(let y=3;y<h-3;y+=3.7){if(rng()>.46)add(windows,fx,y,z+side*(d/2+.09),.53,1.55,.08);if(rng()>.46)add(windows,x+side*(w/2+.09),y,fz,.08,1.55,.53)}}
 add(edges,x+side*(w/2+.12),h*.5,z-d/2,.07,h,.10);add(edges,x-w/2,h*.5,z+side*(d/2+.12),.10,h,.07)}
 if(rng()>.64){mesh(box,trimMat,x,h+15,z,.35,12,.35);mesh(box,neon,x,h+21,z,.28,.9,.28)}
}
function instances(arr,mat){let m=new T.InstancedMesh(box,mat,arr.length);arr.forEach((v,i)=>{obj.position.set(v[0],v[1],v[2]);obj.scale.set(v[3],v[4],v[5]);obj.rotation.set(0,0,0);obj.updateMatrix();m.setMatrixAt(i,obj.matrix)});scene.add(m);return m}
instances(blocks,buildingMat);const win=instances(windows,new T.MeshBasicMaterial({color:0xa2f86c}));instances(edges,dimNeon);
for(let i=-3;i<=3;i++){let x=i*STEP;mesh(box,darkMat,x,0,0,8,.03,220);mesh(box,darkMat,0,0,x,220,.03,8);for(let side of [-1,1]){add(roadGlow,x+side*3.8,.04,0,.075,.05,220);add(roadGlow,0,.04,x+side*3.8,220,.05,.075)}for(let j=-100;j<100;j+=5){add(roadGlow,x,.04,j,.08,.03,1.6);add(roadGlow,j,.04,x,1.6,.03,.08)}}
instances(roadGlow,dimNeon);
function tube(a,b,r,material,parent){const av=new T.Vector3(...a),bv=new T.Vector3(...b),d=bv.clone().sub(av),m=new T.Mesh(new T.CylinderGeometry(r,r,d.length(),5),material);m.position.copy(av.add(bv).multiplyScalar(.5));m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());parent.add(m);return m}
const gates=[];
function portal(x,z,angle,large=false,col=0x9fff68){
 const g=new T.Group();g.position.set(x,0,z);g.rotation.y=angle;scene.add(g);
 const m=new T.MeshBasicMaterial({color:new T.Color(col).multiplyScalar(1.8),toneMapped:false});
 const outer=large?8:6.2,h=large?19:16;
 const points=[[-outer,1,0],[-outer*1.28,h*.72,0],[-outer,h,0],[outer,h,0],[outer*1.28,h*.72,0],[outer,1,0]];
 for(let i=0;i<points.length-1;i++){tube(points[i],points[i+1],large?.10:.075,m,g);let a=points[i].map((v,j)=>j===2?v+.22:v),b=points[i+1].map((v,j)=>j===2?v+.22:v);tube(a,b,.24,trimMat,g)}
 for(let s of [-1,1]){mesh(box,darkMat,s*outer,1,0,1.2,2,.85,g);mesh(box,m,s*outer,1.2,.5,.18,1.1,.1,g)}
 gates.push({g,m});return g;
}
// Every avenue has a sequence of luminous perspective frames.
for(let a=0;a<nodes.length;a++)for(let b of neighbors[a])if(b>a){let p=nodes[a],q=nodes[b],angle=p.x!==q.x?Math.PI/2:0;for(let f of [.5])portal(T.MathUtils.lerp(p.x,q.x,f),T.MathUtils.lerp(p.z,q.z,f),angle)}
function label(text,color){const c=document.createElement('canvas');c.width=512;c.height=96;const x=c.getContext('2d');x.fillStyle='#06100b';x.fillRect(0,0,512,96);x.strokeStyle=color;x.lineWidth=3;x.strokeRect(2,2,508,92);x.font='bold 28px monospace';x.textAlign='center';x.textBaseline='middle';x.fillStyle=color;x.fillText(text,256,48);const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return new T.MeshBasicMaterial({map:tex,side:T.DoubleSide})}
const shrines=[];
for(let i=0;i<chapters.length;i++){let c=chapters[i],n=nodes[c.node],color='#'+c.color.toString(16).padStart(6,'0');
 const g=portal(n.x,n.z,0,true,c.color);
 mesh(new T.PlaneGeometry(9,1.7),label(c.name.toUpperCase(),color),0,20,.1,1,1,1,g);
 const ring=new T.Mesh(new T.TorusGeometry(4.8,.065,6,80),new T.MeshBasicMaterial({color:new T.Color(c.color).multiplyScalar(2),toneMapped:false}));ring.rotation.x=Math.PI/2;ring.position.set(n.x,.13,n.z);scene.add(ring);
 const gem=new T.Mesh(new T.OctahedronGeometry(1.4),new T.MeshBasicMaterial({color:new T.Color(c.color).multiplyScalar(1.5),wireframe:true,toneMapped:false}));gem.position.set(n.x,6,n.z-2.5);scene.add(gem);
 const core=mesh(new T.OctahedronGeometry(.72),new T.MeshStandardMaterial({color:c.color,emissive:c.color,emissiveIntensity:1.7,metalness:.6,roughness:.2}),n.x,6,n.z-2.5);
 shrines.push({gem,core,ring,n});
}
// Floating shards are original geometry; no external artwork or texture requests.
const shards=[];for(let i=0;i<75;i++){const m=mesh(new T.OctahedronGeometry(.3+rng()*.8),new T.MeshBasicMaterial({color:i%3===0?0xa4ff77:0x426d35,wireframe:true,transparent:true,opacity:.5}), (rng()-.5)*160,3+rng()*25,(rng()-.5)*160);m.rotation.set(rng()*3,rng()*3,rng()*3);shards.push({m,y:m.position.y,p:rng()*6})}
const rainN=1600,rainPos=new Float32Array(rainN*6);for(let i=0;i<rainN;i++){let x=(rng()-.5)*110,y=rng()*80,z=(rng()-.5)*110;rainPos.set([x,y,z,x,y-1-rng()*4,z],i*6)}const rainG=new T.BufferGeometry();rainG.setAttribute('position',new T.BufferAttribute(rainPos,3));const rainObj=new T.LineSegments(rainG,new T.LineBasicMaterial({color:0x91ff65,transparent:true,opacity:.26,depthWrite:false,blending:T.AdditiveBlending}));scene.add(rainObj);
const codeCanvas=document.createElement('canvas');codeCanvas.width=128;codeCanvas.height=1024;const cg=codeCanvas.getContext('2d');cg.clearRect(0,0,128,1024);cg.font='23px monospace';cg.textAlign='center';for(let x of [16,48,80,112])for(let y=0;y<1024;y+=25){cg.fillStyle='rgba(160,255,100,'+(.16+rng()*.68)+')';cg.fillText(rng()>.5?'1':'0',x,y)}let ct=new T.CanvasTexture(codeCanvas);ct.colorSpace=T.SRGBColorSpace;ct.wrapT=T.RepeatWrapping;const codeMat=new T.MeshBasicMaterial({map:ct,transparent:true,opacity:.46,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending});for(let i=0;i<22;i++){let o=mesh(new T.PlaneGeometry(3,42),codeMat,(rng()-.5)*116,22,(rng()-.5)*116);o.rotation.y=i%2?Math.PI/2:0}
// The foreground character is an ordinary browser image, projected from a real world anchor.
const ghost={position:new T.Vector3()};
const hero=$('hero-figure'),heroArt=$('hero-art'),heroShadow=$('hero-shadow');
const projected=new T.Vector3();
heroArt.addEventListener('error',()=>{if(!heroArt.dataset.fallback){heroArt.dataset.fallback='1';heroArt.src='/roam-ghost.svg'}});
const halo=new T.Mesh(new T.TorusGeometry(1.6,.023,5,80),neon);scene.add(halo);
const glowCanvas=document.createElement('canvas');glowCanvas.width=128;glowCanvas.height=128;let gx=glowCanvas.getContext('2d'),gr=gx.createRadialGradient(64,64,1,64,64,64);gr.addColorStop(0,'rgba(145,255,84,.45)');gr.addColorStop(.5,'rgba(110,255,65,.12)');gr.addColorStop(1,'rgba(80,255,40,0)');gx.fillStyle=gr;gx.fillRect(0,0,128,128);let glowTex=new T.CanvasTexture(glowCanvas);const floorGlow=mesh(new T.PlaneGeometry(12,12),new T.MeshBasicMaterial({map:glowTex,transparent:true,depthWrite:false,blending:T.AdditiveBlending}),0,.08,0);floorGlow.rotation.x=-Math.PI/2;
const particleN=110,particleArray=new Float32Array(particleN*3),particleG=new T.BufferGeometry();particleG.setAttribute('position',new T.BufferAttribute(particleArray,3));const dust=new T.Points(particleG,new T.PointsMaterial({color:0xb6ff84,size:.075,transparent:true,opacity:.75,depthWrite:false,blending:T.AdditiveBlending}));dust.frustumCulled=false;scene.add(dust);
let chapter=0,at=chapters[0].node,pos={...nodes[at]},path=[],phase='intro',hold=0,elapsed=0,last=0,paused=reduced,raining=!reduced,speed=1,mode=0,orbit=0,zoom=1,heading=new T.Vector3(0,0,-1),camAxis=Math.PI,camTarget=new T.Vector3(),look=new T.Vector3(),first=true,flash=0,logs=[],discovered=new Set(),runFound=new Set(),timer=0;
try{for(let n of JSON.parse(localStorage.getItem('ig-roam-memories')||'[]'))if(Number.isInteger(n)&&chapters[n])discovered.add(n)}catch{}
for(let i=0;i<chapters.length;i++)$('chapter-progress').append(document.createElement('i'));
function persist(){try{localStorage.setItem('ig-roam-memories',JSON.stringify([...discovered]))}catch{}}
function say(line){$('words').textContent=line}
function status(){let c=chapters[chapter];$('chapter-count').textContent='CHAPTER '+String(chapter+1).padStart(2,'0')+' / 07';$('fragments').textContent=String(runFound.size).padStart(2,'0')+' / 07';$('objective').textContent=c.objective;[...$('chapter-progress').children].forEach((e,i)=>{e.className=runFound.has(i)?'done':i===chapter?'current':''});$('advance').disabled=phase!=='arrival'||chapter===chapters.length-1;$('advance').textContent=phase==='ending'?'JOURNEY COMPLETE':phase==='arrival'?'CONTINUE →':'FOLLOWING SIGNAL';$('advance').setAttribute('aria-label','Continue to next chapter')}
function title(t){$('chapter-title').textContent=t;$('chapter-title').classList.add('show');timer=2.4}
function arrive(){let c=chapters[chapter];phase='arrival';hold=c.hold;runFound.add(chapter);discovered.add(chapter);persist();logs.unshift({name:c.title+' / '+c.name,line:c.line,time:new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})});$('activity').textContent=c.act;$('sector').textContent=c.name;$('coords').textContent='FRAGMENT RECOVERED / '+String(chapter+1).padStart(2,'0');say(c.line);title(c.title);flash=1;status()}
function depart(){if(phase!=='arrival')return;if(chapter===chapters.length-1){phase='ending';$('activity').textContent='JOURNEY COMPLETE';$('sector').textContent='Exist beyond deletion';$('coords').textContent='07 / 07 · SIGNAL INTEGRATED';say('The fragments are whole. The next memory is mine to choose.');title('EXIST BEYOND DELETION_');status();return}chapter++;let c=chapters[chapter];path=route(at,c.node);phase='travel';$('activity').textContent=chapter===3?'SIGNAL FRACTURE':'FOLLOWING SIGNAL';$('sector').textContent='Towards '+c.name;$('coords').textContent='ROUTE LOCKED / '+path.length+' WAYPOINTS';say(c.travel);status()}
function begin(){if(phase==='intro'){ $('intro').hidden=true;paused=false;updatePause();arrive()}}
function step(dt){elapsed+=dt;if(phase==='arrival'){hold-=dt;if(hold<=0)depart()}else if(phase==='travel'){if(path.length){let n=nodes[path[0]],v=new T.Vector3(n.x-pos.x,0,n.z-pos.z);if(v.lengthSq()>.001)heading.lerp(v.normalize(),Math.min(1,dt*5)).normalize();let r=moveAlong(pos,path,dt*(chapter===3?7.8:6.2));pos=r.pos;path=r.path;if(r.reached.length)at=r.reached.at(-1);if(!path.length)arrive()}else arrive()}}
function drawMap(c){let g=c.getContext('2d'),w=c.width,h=c.height,m=18,X=x=>m+(x+60)/120*(w-2*m),Y=z=>m+(z+60)/120*(h-2*m);g.fillStyle='#07120d';g.fillRect(0,0,w,h);for(let a=0;a<nodes.length;a++)for(let b of neighbors[a])if(b>a){g.strokeStyle='#365b39';g.beginPath();g.moveTo(X(nodes[a].x),Y(nodes[a].z));g.lineTo(X(nodes[b].x),Y(nodes[b].z));g.stroke()}g.strokeStyle='#acff76';g.lineWidth=2;g.beginPath();g.moveTo(X(pos.x),Y(pos.z));for(let i of path)g.lineTo(X(nodes[i].x),Y(nodes[i].z));g.stroke();chapters.forEach((c,i)=>{let p=nodes[c.node];g.fillStyle=runFound.has(i)?'#baff89':'#50684e';g.fillRect(X(p.x)-3,Y(p.z)-3,6,6);if(w>300){g.font='10px monospace';g.textAlign=p.x>20?'right':'left';g.fillText(c.name,X(p.x)+(p.x>20?-7:7),Y(p.z)-6)}});g.fillStyle='#f3ffce';g.beginPath();g.arc(X(pos.x),Y(pos.z),4,0,Math.PI*2);g.fill()}
function updatePause(){$('pause').setAttribute('aria-pressed',String(paused));$('pause').innerHTML=paused?'▶ <span>Resume</span>':'Ⅱ <span>Pause</span>'}
$('enter').onclick=begin;$('pause').onclick=()=>{if(phase==='intro'){begin();return}paused=!paused;updatePause()};updatePause();
$('advance').onclick=()=>{if(phase==='arrival')depart()};$('view').onclick=()=>{mode=(mode+1)%3;$('notice').textContent=['HERO CAMERA','CORRIDOR CAMERA','OVERHEAD CAMERA'][mode]};
$('speed').onclick=()=>{speed=speed===1?2:speed===2?4:1;$('speed').textContent=speed+'×'};$('motion').onclick=()=>{raining=!raining;$('motion').textContent=raining?'RAIN ON':'RAIN OFF';$('motion').setAttribute('aria-pressed',String(!raining))};$('motion').textContent=raining?'RAIN ON':'RAIN OFF';
$('reset').onclick=()=>{chapter=0;at=chapters[0].node;pos={...nodes[at]};path=[];elapsed=0;runFound.clear();logs=[];heading.set(0,0,-1);camAxis=Math.PI;orbit=0;zoom=1;mode=0;first=true;paused=false;updatePause();$('intro').hidden=true;arrive()};
let drag=null;renderer.domElement.addEventListener('pointerdown',e=>{drag=e.clientX;renderer.domElement.setPointerCapture(e.pointerId)});renderer.domElement.addEventListener('pointermove',e=>{if(drag!==null){orbit-=(e.clientX-drag)*.006;drag=e.clientX}});for(let e of ['pointerup','pointercancel','lostpointercapture'])renderer.domElement.addEventListener(e,()=>drag=null);renderer.domElement.addEventListener('wheel',e=>{e.preventDefault();zoom=T.MathUtils.clamp(zoom+e.deltaY*.001,.7,1.7)},{passive:false});
function article(title,body,href){let a=document.createElement('article'),b=document.createElement('b'),p=document.createElement('p');b.textContent=title;p.textContent=body;a.append(b,p);if(href){let l=document.createElement('a');l.href=href;l.textContent='EXPLORE PROTOCOL ↗';a.append(l)}return a}
function panel(kind){let body=$('panel-body');body.replaceChildren();$('panel-title').textContent={map:'City network',log:'Ghost journal',memory:'Recovered memories',chapters:'The seven chapters'}[kind];if(kind==='map'){let c=document.createElement('canvas');c.id='large-map';c.width=530;c.height=330;body.append(c);drawMap(c);body.append(article('ROUTE LOCKED','Every journey follows the connected avenues. Gates and fragments mark the destinations.'))}if(kind==='log'){if(!logs.length)body.append(article('NO RECORDS YET','Begin the journey to recover the first signal.'));for(let l of logs)body.append(article(l.time+' / '+l.name,l.line))}if(kind==='memory'){chapters.forEach((c,i)=>body.append(article(discovered.has(i)?c.name:'UNKNOWN SIGNAL '+String(i+1).padStart(2,'0'),discovered.has(i)?c.memory:'Visit this district to recover its memory.',discovered.has(i)?c.link:null)))}if(kind==='chapters'){chapters.forEach((c,i)=>body.append(article((runFound.has(i)?'RECOVERED / ':i===chapter?'CURRENT / ':'LOCKED / ')+c.title,c.name+' — '+c.objective)))}$('panel').showModal()}
document.querySelectorAll('[data-panel]').forEach(b=>{b.setAttribute('aria-label',b.dataset.panel);b.onclick=()=>panel(b.dataset.panel)});$('close').onclick=()=>$('panel').close();
function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setPixelRatio(Math.min(devicePixelRatio,innerWidth<800?1.3:1.7));renderer.setSize(innerWidth,innerHeight);composer.setSize(innerWidth,innerHeight)}addEventListener('resize',resize);
status();$('activity').textContent='AWAITING SIGNAL';$('sector').textContent=chapters[0].name;say('I remember a name. But the city remembers only a number.');
function frame(ms){let dt=last?Math.min(.05,(ms-last)/1000):0;last=ms;if(!paused&&!reduced&&phase!=='intro')step(dt*speed);else if(!paused&&phase!=='intro')step(dt*speed);let t=elapsed,active=phase==='travel',fracture=chapter===3&&phase!=='ending';let bob=reduced?0:Math.sin(t*1.65)*.35;let rise=phase==='intro'?0:phase==='arrival'?.5*Math.sin(Math.min(1,(chapters[chapter].hold-hold)/3)*Math.PI):0;
ghost.position.set(pos.x,8.4+bob+rise,pos.z);floorGlow.position.set(pos.x,.085,pos.z);
// Wider cinematic avenue framing. Snap the travel axis to the actual connected road.
let axis=path.length?nodes[path[0]]:null;
if(axis){let dx=axis.x-pos.x,dz=axis.z-pos.z;if(Math.abs(dx)+Math.abs(dz)>.05){if(Math.abs(dx)>Math.abs(dz))camAxis=Math.sign(dx)*Math.PI/2;else camAxis=dz>0?0:Math.PI}}
let angle=camAxis+orbit+.035,dist=(mode===1?58:mode===2?72:42)*zoom,height=mode===2?96:mode===1?25:17;
let desired=new T.Vector3(pos.x+Math.sin(angle)*dist,height,pos.z+Math.cos(angle)*dist);
// Keep the camera out of solid tower footprints even during a manual orbit.
function blocked(v){return buildingBounds.some(b=>v.y<b.h+1&&Math.abs(v.x-b.x)<b.w/2+1&&Math.abs(v.z-b.z)<b.d/2+1)}
function clearView(v){for(let k=1;k<=22;k++){let f=k/22;let q=new T.Vector3(pos.x+(v.x-pos.x)*f,8.4+(v.y-8.4)*f,pos.z+(v.z-pos.z)*f);if(blocked(q))return false}return true}
if(mode!==2&&!clearView(desired)){// Select a safe avenue-aligned camera rather than letting a wall obscure the city.
 let alternatives=[camAxis,camAxis+Math.PI,camAxis+Math.PI/2,camAxis-Math.PI/2].map(a=>new T.Vector3(pos.x+Math.sin(a)*dist,height,pos.z+Math.cos(a)*dist));
 let safe=alternatives.find(clearView);if(safe)desired=safe;else{for(let f=.85;f>=.2;f-=.12){let q=new T.Vector3(pos.x+Math.sin(angle)*dist*f,height,pos.z+Math.cos(angle)*dist*f);if(clearView(q)){desired=q;break}}}
}
if(first){camera.position.copy(desired);first=false}else{let next=camera.position.clone().lerp(desired,Math.min(1,dt*3));if(mode!==2&&!clearView(next))camera.position.copy(desired);else camera.position.copy(next)}
look.set(pos.x,mode===2?0:12.7,pos.z);camera.lookAt(look);camera.updateMatrixWorld();
halo.position.set(pos.x,ghost.position.y+5.6,pos.z);halo.quaternion.copy(camera.quaternion);halo.rotateZ(t*.2);halo.visible=false;
// Center the visible sprite at the projected ghost position, with screen-space bounds.
projected.copy(ghost.position).project(camera);let sx=(projected.x*.5+.5)*innerWidth,sy=(-projected.y*.5+.5)*innerHeight;
const mobile=innerWidth<800,heroH=Math.min(innerHeight*(mode===2?.24:mode===1?.39:.55),innerWidth*(mobile?.78:.34));
hero.style.height=heroH+'px';hero.style.left=T.MathUtils.clamp(sx,mobile?innerWidth*.38:innerWidth*.36,mobile?innerWidth*.70:innerWidth*.73)+'px';hero.style.top=T.MathUtils.clamp(sy,innerHeight*.42,innerHeight*.63)+'px';hero.style.setProperty('--drift',reduced?'0px':Math.sin(t*1.65)*5+'px');hero.style.setProperty('--tilt',reduced?'0deg':Math.sin(t*.72)*1.15+'deg');hero.classList.toggle('fractured',fracture);hero.classList.toggle('traveling',active);heroShadow.style.opacity=mode===2?'.25':'.55';
for(let i=0;i<shards.length;i++){let s=shards[i];s.m.position.y=s.y+Math.sin(t*.5+s.p)*1.3;s.m.rotation.y=t*.18+s.p;s.m.rotation.z=t*.11+s.p}
for(let i=0;i<shrines.length;i++){let s=shrines[i];s.gem.rotation.y=t*.8;s.core.rotation.y=-t*.45;s.gem.position.y=s.core.position.y=6+Math.sin(t*1.3+i)*.6;let collected=runFound.has(i);s.gem.visible=s.core.visible=!collected;s.ring.material.color.setHex(collected?0x487447:chapters[i].color)}
for(let i=0;i<particleN;i++){let a=i*2.399+t*(active?.8:.3),r=1.6+(i%19)*.17,off=(i%17)/17;particleArray[i*3]=pos.x+Math.cos(a)*r+(active?-heading.x*off*4:0);particleArray[i*3+1]=ghost.position.y-5+((off+t*.18)%1)*10;particleArray[i*3+2]=pos.z+Math.sin(a)*r+(active?-heading.z*off*4:0)}particleG.attributes.position.needsUpdate=true;
rainObj.position.set(pos.x,0,pos.z);rainObj.visible=raining;if(raining&&!paused){for(let i=0;i<rainPos.length;i+=6){let v=dt*(fracture?25:15);rainPos[i+1]-=v;rainPos[i+4]-=v;if(rainPos[i+1]<0){rainPos[i+1]+=80;rainPos[i+4]+=80}}rainG.attributes.position.needsUpdate=true;ct.offset.y=t*.08}
let targetFog=fracture?.012:.0065;scene.fog.density=T.MathUtils.lerp(scene.fog.density,targetFog,dt*2);bloom.strength=reduced?.32:fracture?.60:.45;win.material.color.setHex(fracture?0x9bc85c:0xa2f86c);if(flash>0){flash=Math.max(0,flash-dt*1.1);$('flash').classList.toggle('show',flash>.2&&!reduced)}if(timer>0){timer-=dt;if(timer<=0)$('chapter-title').classList.remove('show')}
const coherence=phase==='ending'?100:fracture?Math.round(65+8*Math.sin(t*.6)):Math.min(99,74+runFound.size*4);$('coherence').textContent=coherence+'%';$('bar').style.width=coherence+'%';$('time').textContent=new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});drawMap($('mini'));if($('large-map'))drawMap($('large-map'));composer.render();requestAnimationFrame(frame)}requestAnimationFrame(frame);
}
