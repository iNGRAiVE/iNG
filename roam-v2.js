import * as T from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {ART_HEIGHT,FIGURE_CENTER,cameraPresets,cameraPosition,segmentClear} from './roam-lens.js';
import {nodes,chapters,neighbors,route,moveAlong,STEP,encounters,guidedRoute} from './roam-story.js';
const $=id=>document.getElementById(id);
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let renderer;try{renderer=new T.WebGLRenderer({canvas:$('world'),antialias:true,alpha:false,powerPreference:'high-performance'})}catch(err){const old=$('world'),fresh=old.cloneNode();old.replaceWith(fresh);$('notice').textContent='WEBGL UNAVAILABLE · COMPATIBILITY MODE';$('hero-figure').hidden=true;$('camera-settings').hidden=true;$('advance').hidden=true;document.querySelector('[data-panel="chapters"]').hidden=true;const legacy=document.createElement('script');legacy.type='module';legacy.src='/roam.js';document.body.append(legacy);}
if(renderer)boot();
function boot(){
const scene=new T.Scene();scene.background=new T.Color(0x25282f);scene.fog=new T.FogExp2(0x25282f,.006);const camera=new T.PerspectiveCamera(62,innerWidth/innerHeight,.1,450);
renderer.setPixelRatio(Math.min(devicePixelRatio,innerWidth<800?1.3:1.7));renderer.setSize(innerWidth,innerHeight);renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.06;
const composer=new EffectComposer(renderer);composer.addPass(new RenderPass(scene,camera));const bloom=new UnrealBloomPass(new T.Vector2(innerWidth,innerHeight),.65,.42,.82);composer.addPass(bloom);composer.addPass(new OutputPass());
const hemi=new T.HemisphereLight(0xc8c9df,0x39373f,1.65);scene.add(hemi);const light=new T.DirectionalLight(0xd5d4eb,1.9);light.position.set(40,80,-30);scene.add(light);
let seed=439;const rng=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
const box=new T.BoxGeometry(1,1,1),obj=new T.Object3D(),buildingMat=new T.MeshStandardMaterial({color:0x35383f,roughness:.9,metalness:.06,flatShading:true}),darkMat=new T.MeshStandardMaterial({color:0x17191e,roughness:.95,metalness:.03}),trimMat=new T.MeshStandardMaterial({color:0x464952,roughness:.88,metalness:.08}),glassMat=new T.MeshStandardMaterial({color:0x252b32,roughness:.78,metalness:.12}),neon=new T.MeshBasicMaterial({color:new T.Color().setRGB(.48,.75,.26),toneMapped:false}),dimNeon=new T.MeshBasicMaterial({color:0x56664b}),groundMat=new T.MeshStandardMaterial({color:0x3a3c43,roughness:1,metalness:0});
function mesh(geo,mat,x,y,z,sx=1,sy=1,sz=1,parent=scene){let m=new T.Mesh(geo,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);parent.add(m);return m}
// Matte, finely textured asphalt. No planar mirror, metalness or specular road highlights.
const asphalt=document.createElement('canvas');asphalt.width=asphalt.height=256;const ag=asphalt.getContext('2d'),pix=ag.createImageData(256,256);for(let y=0;y<256;y++)for(let x=0;x<256;x++){let k=(y*256+x)*4;let v=170+Math.floor(rng()*43)+Math.sin(x*.16)*4+Math.cos(y*.13)*4;pix.data[k]=v;pix.data[k+1]=v;pix.data[k+2]=v+3;pix.data[k+3]=255}ag.putImageData(pix,0,0);const asphaltTex=new T.CanvasTexture(asphalt);asphaltTex.colorSpace=T.SRGBColorSpace;asphaltTex.wrapS=asphaltTex.wrapT=T.RepeatWrapping;asphaltTex.repeat.set(100,100);asphaltTex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());groundMat.map=asphaltTex;groundMat.needsUpdate=true;
const ground=mesh(new T.PlaneGeometry(300,300),groundMat,0,-.06,0);ground.rotation.x=-Math.PI/2;
const grid=new T.GridHelper(300,100,0x2e5538,0x1e3228);grid.position.y=.035;grid.material.transparent=true;grid.material.opacity=.07;scene.add(grid);
// Soft neutral character fill light, not a glowing floor effect.
const glowLight=new T.PointLight(0xd0c9ed,1.1,4,2);scene.add(glowLight);

const blocks=[],windows=[],edges=[],roadGlow=[],buildingBounds=[],details=[],lamps=[];
function add(arr,x,y,z,sx,sy,sz){arr.push([x,y,z,sx,sy,sz])}
for(let zi=-4;zi<4;zi++)for(let xi=-4;xi<4;xi++){
 let x=(xi+.5)*STEP,z=(zi+.5)*STEP,w=12.5+rng()*3.5,d=12.5+rng()*3.5,h=26+rng()*76;
 buildingBounds.push({x,z,w:w+2,d:d+2,h:h+24});
 add(blocks,x,h/2,z,w,h,d);
 add(details,x,3.2,z-d/2-.12,w*.88,.18,.5);add(details,x+w/2+.12,3.2,z,.5,.18,d*.88);
 for(let f of [-.36,.36]){add(details,x+w*f,1.55,z-d/2-.16,.18,3.1,.35);add(details,x+w/2+.16,1.55,z+d*f,.35,3.1,.18)}
 for(let y=6;y<h;y+=7.4){add(details,x,y,z-d/2-.18,w*.9,.10,.42);add(details,x+w/2+.18,y,z,.42,.10,d*.9)}add(blocks,x,h+4,z,w*.75,8,d*.75);add(blocks,x,h+9,z,w*.38,3,d*.42);
 mesh(box,darkMat,x,.45,z,w+2,.9,d+2);
 mesh(box,glassMat,x,h*.50,z-d/2-.05,w*.72,h*.86,.14);
 mesh(box,glassMat,x+w/2+.05,h*.5,z,.14,h*.86,d*.7);
 for(let side of [-1,1]){for(let k=-2;k<=2;k++){let fx=x+k*w/6,fz=z+k*d/6;for(let y=3;y<h-3;y+=3.7){if(rng()>.28)add(windows,fx,y,z+side*(d/2+.09),1.25,.92,.08);if(rng()>.28)add(windows,x+side*(w/2+.09),y,fz,.08,.92,1.25)}}
 add(edges,x+side*(w/2+.12),h*.5,z-d/2,.07,h,.10);add(edges,x-w/2,h*.5,z+side*(d/2+.12),.10,h,.07)}
 for(let k=-1;k<=1;k++){add(edges,x+k*w/4,h*.5,z-d/2-.13,.16,h*.91,.12);add(edges,x+w/2+.13,h*.5,z+k*d/4,.12,h*.91,.16)}
 for(let y=9;y<h;y+=14){add(edges,x,y,z-d/2-.16,w*.94,.14,.16);add(edges,x+w/2+.16,y,z,.16,.14,d*.94)}
 if(rng()>.64){mesh(box,trimMat,x,h+15,z,.35,12,.35);mesh(box,neon,x,h+21,z,.28,.9,.28)}
}
function instances(arr,mat){let m=new T.InstancedMesh(box,mat,arr.length);arr.forEach((v,i)=>{obj.position.set(v[0],v[1],v[2]);obj.scale.set(v[3],v[4],v[5]);obj.rotation.set(0,0,0);obj.updateMatrix();m.setMatrixAt(i,obj.matrix)});scene.add(m);return m}
instances(blocks,buildingMat);instances(details,trimMat);const win=instances(windows,new T.MeshBasicMaterial({color:0x8aa666}));instances(edges,dimNeon);
for(let i=-3;i<=3;i++){let x=i*STEP;mesh(box,groundMat,x,0,0,12,.03,220);mesh(box,groundMat,0,0,x,220,.03,12);for(let side of [-1,1]){add(roadGlow,x+side*5.6,.04,0,.075,.05,220);add(roadGlow,0,.04,x+side*5.6,220,.05,.075)}for(let j=-100;j<100;j+=5){add(roadGlow,x,.04,j,.08,.03,1.6);add(roadGlow,j,.04,x,1.6,.03,.08)}}
// Liminal intersections: pedestrian stripes, low curbs and faint roadway reflections.
const crossings=[],curbs=[],reflections=[];
for(let a of nodes){for(let s of [-1,1])for(let k=-3;k<=3;k++){add(crossings,a.x+k*1.15,.055,a.z+s*5.1,.54,.025,1.7);add(crossings,a.x+s*5.1,.055,a.z+k*1.15,1.7,.025,.54)}}
for(let i=-3;i<=3;i++)for(let j=-3;j<3;j++){let a=i*STEP,b=(j+.5)*STEP;for(let s of [-1,1]){add(curbs,a+s*6.25,.10,b,.25,.22,17);add(curbs,b,.10,a+s*6.25,17,.22,.25);add(reflections,a+s*4.9,.037,b,.24,.012,10);add(reflections,b,.037,a+s*4.9,10,.012,.24)}}
instances(roadGlow,new T.MeshBasicMaterial({color:0x59654a}));instances(crossings,new T.MeshBasicMaterial({color:0x606267}));instances(curbs,trimMat);// Decorative reflection strips intentionally omitted.

// Human-scale lamps and curb bollards establish depth along the avenues.
for(let p of nodes){for(let s of [-1,1]){let x=p.x+s*6.7,z=p.z+6.7;mesh(box,trimMat,x,1.65,z,.12,3.3,.12);mesh(box,trimMat,x-s*.4,3.25,z,.9,.09,.14);mesh(box,neon,x-s*.77,3.15,z,.34,.07,.18);mesh(box,darkMat,x,.24,z,.33,.48,.33)}}
function tube(a,b,r,material,parent){const av=new T.Vector3(...a),bv=new T.Vector3(...b),d=bv.clone().sub(av),m=new T.Mesh(new T.CylinderGeometry(r,r,d.length(),5),material);m.position.copy(av.add(bv).multiplyScalar(.5));m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());parent.add(m);return m}
const gates=[];
function portal(x,z,angle,large=false,col=0x9fff68){
 const g=new T.Group();g.position.set(x,0,z);g.rotation.y=angle;scene.add(g);
 const m=new T.MeshBasicMaterial({color:new T.Color(col).multiplyScalar(.38),toneMapped:true});
 const outer=large?8:6.2,h=large?19:16;
 const points=[[-outer,1,0],[-outer*1.28,h*.72,0],[-outer,h,0],[outer,h,0],[outer*1.28,h*.72,0],[outer,1,0]];
 for(let i=0;i<points.length-1;i++){tube(points[i],points[i+1],large?.055:.035,m,g);let a=points[i].map((v,j)=>j===2?v+.22:v),b=points[i+1].map((v,j)=>j===2?v+.22:v);tube(a,b,.24,trimMat,g)}
 for(let s of [-1,1]){mesh(box,darkMat,s*outer,1,0,1.2,2,.85,g);mesh(box,m,s*outer,1.2,.5,.18,1.1,.1,g)}
 gates.push({g,m});return g;
}
// Every avenue has a sequence of luminous perspective frames.
for(let a=0;a<nodes.length;a++)for(let b of neighbors[a])if(b>a){let p=nodes[a],q=nodes[b],angle=p.x!==q.x?Math.PI/2:0;for(let f of ((a+b)%4===0?[.5]:[]))portal(T.MathUtils.lerp(p.x,q.x,f),T.MathUtils.lerp(p.z,q.z,f),angle)}
function label(text,color){const c=document.createElement('canvas');c.width=512;c.height=96;const x=c.getContext('2d');x.fillStyle='#06100b';x.fillRect(0,0,512,96);x.strokeStyle=color;x.lineWidth=3;x.strokeRect(2,2,508,92);x.font='bold 28px monospace';x.textAlign='center';x.textBaseline='middle';x.fillStyle=color;x.fillText(text,256,48);const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return new T.MeshBasicMaterial({map:tex,side:T.DoubleSide})}
const shrines=[];
for(let i=0;i<chapters.length;i++){let c=chapters[i],n=nodes[c.node],color='#'+c.color.toString(16).padStart(6,'0');
 const g=portal(n.x,n.z,0,true,c.color);g.scale.set(.8,.8,.8);
 mesh(new T.PlaneGeometry(9,1.7),label(c.name.toUpperCase(),color),0,20,.1,1,1,1,g);
 const ring=new T.Mesh(new T.TorusGeometry(4.8,.065,6,80),new T.MeshBasicMaterial({color:new T.Color(c.color).multiplyScalar(.30),transparent:true,opacity:.40}));ring.rotation.x=Math.PI/2;ring.position.set(n.x,.13,n.z);scene.add(ring);
 const gem=new T.Mesh(new T.BoxGeometry(.48,2.8,.48),new T.MeshStandardMaterial({color:0x484b52,roughness:.9,metalness:.08}));gem.position.set(n.x+4.7,1.4,n.z-3.5);scene.add(gem);
 const core=mesh(new T.BoxGeometry(.12,.95,.04),new T.MeshStandardMaterial({color:0x83976a,emissive:c.color,emissiveIntensity:.075,metalness:0,roughness:1}),n.x+4.7,2.1,n.z-3.24);
 shrines.push({gem,core,ring,n});
}
// Distinct guide entities live at street intersections, not in the HUD.
const guides=encounters.map((e,i)=>{
 const n=nodes[chapters[i].node],g=new T.Group(),m=new T.MeshBasicMaterial({color:new T.Color(e.color).multiplyScalar(.60),transparent:true,opacity:.76,toneMapped:true}),wire=m.clone();wire.wireframe=true;wire.opacity=.32;
 const offset=(i%2?1:-1)*4.2;g.position.set(n.x+offset*.55,1.62,n.z+2.2);g.scale.setScalar(.48);scene.add(g);
 const core=mesh(new T.IcosahedronGeometry(.85,1),m,0,0,0,1,1,1,g);
 if(e.kind==='eye'){mesh(new T.SphereGeometry(.38,18,12),new T.MeshBasicMaterial({color:0x061009}),0,0,.72,1,1,1,g);mesh(new T.TorusGeometry(1.35,.055,6,48),m,0,0,0,1.25,.65,1,g)}
 if(e.kind==='archive'){for(let k=0;k<3;k++)mesh(box,wire,0,-1+k*.85,0,2.2,.45,1.65,g)}
 if(e.kind==='twin'){core.scale.set(.7,1.5,.7);mesh(new T.OctahedronGeometry(1.15),wire,0,-1.55,0,1.2,1.4,.7,g);mesh(new T.SphereGeometry(.55,12,8),m,0,1.05,0,1,1,1,g)}
 if(e.kind==='choir'){for(let k=0;k<5;k++){let a=k*2*Math.PI/5;mesh(new T.OctahedronGeometry(.48),m,Math.cos(a)*1.7,Math.sin(a)*1.15,0,1,1,1,g)}}
 if(e.kind==='gate'){mesh(new T.TorusGeometry(1.45,.085,6,48),m,0,0,0,1,1.3,1,g);mesh(new T.OctahedronGeometry(1.2),wire,0,0,0,1.8,1.8,1,g)}
 if(e.kind==='lost'||e.kind==='signal'){for(let k=0;k<7;k++){let a=k*2.4;mesh(new T.OctahedronGeometry(.22),m,Math.cos(a)*1.3,(k-3)*.38,Math.sin(a)*.8,1,1,1,g)}}
 const ring=mesh(new T.TorusGeometry(1.5,.026,6,48),m,0,-3.25,0,1,1,1,g);ring.rotation.x=Math.PI/2;
 const tag=mesh(new T.PlaneGeometry(5.5,1.03),label(e.name,'#'+e.color.toString(16).padStart(6,'0')),0,2.1,0,1,1,1,g);
 return {g,core,tag,ring,base:1.62};
});
const trail=new T.Group();scene.add(trail);const trailMat=new T.MeshBasicMaterial({color:0x93ad6b,transparent:true,opacity:.34,depthWrite:false});const trailGeo=new T.BoxGeometry(.16,.035,1.1);
function showTrail(start,waypoints){while(trail.children.length)trail.remove(trail.children[0]);let p=start;for(let id of waypoints){let q=nodes[id],dx=q.x-p.x,dz=q.z-p.z,len=Math.hypot(dx,dz);for(let k=2;k<len;k+=2.7){let m=mesh(trailGeo,trailMat,p.x+dx*k/len,.09,p.z+dz*k/len,1,1,1,trail);m.rotation.y=Math.atan2(dx,dz)}p=q}}
 // Floating shards are original geometry; no external artwork or texture requests.
const shards=[];for(let i=0;i<12;i++){const m=mesh(new T.OctahedronGeometry(.3+rng()*.8),new T.MeshBasicMaterial({color:0x697267,wireframe:true,transparent:true,opacity:.10}), (rng()-.5)*160,3+rng()*25,(rng()-.5)*160);m.rotation.set(rng()*3,rng()*3,rng()*3);shards.push({m,y:m.position.y,p:rng()*6})}
const rainN=1600,rainPos=new Float32Array(rainN*6);for(let i=0;i<rainN;i++){let x=(rng()-.5)*110,y=rng()*80,z=(rng()-.5)*110;rainPos.set([x,y,z,x,y-1-rng()*4,z],i*6)}const rainG=new T.BufferGeometry();rainG.setAttribute('position',new T.BufferAttribute(rainPos,3));const rainObj=new T.LineSegments(rainG,new T.LineBasicMaterial({color:0xb9bdc9,transparent:true,opacity:.13,depthWrite:false,blending:T.AdditiveBlending}));scene.add(rainObj);
const codeCanvas=document.createElement('canvas');codeCanvas.width=128;codeCanvas.height=1024;const cg=codeCanvas.getContext('2d');cg.clearRect(0,0,128,1024);cg.font='23px monospace';cg.textAlign='center';for(let x of [16,48,80,112])for(let y=0;y<1024;y+=25){cg.fillStyle='rgba(160,255,100,'+(.16+rng()*.68)+')';cg.fillText(rng()>.5?'1':'0',x,y)}let ct=new T.CanvasTexture(codeCanvas);ct.colorSpace=T.SRGBColorSpace;ct.wrapT=T.RepeatWrapping;const codeMat=new T.MeshBasicMaterial({map:ct,transparent:true,opacity:.46,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending});for(let i=0;i<22;i++){let o=mesh(new T.PlaneGeometry(3,42),codeMat,(rng()-.5)*116,22,(rng()-.5)*116);o.rotation.y=i%2?Math.PI/2:0}
// The foreground character is an ordinary browser image, projected from a real world anchor.
const ghost={position:new T.Vector3()};
const hero=$('hero-figure'),heroArt=$('hero-art'),heroShadow=$('hero-shadow');
const projected=new T.Vector3();
// Native SVG decoding first, then a canvas-backed world-space sprite. Retain the HTML fallback.
// Full-resolution, transparent anime art on a depth-tested deformable world-space plane.
// CPU vertex motion keeps the face stable and gently moves the hair and trailing fabric.
let spriteReady=false;const spriteMat=new T.MeshBasicMaterial({transparent:true,alphaTest:.018,depthTest:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,color:0xffffff});
const heroGeo=new T.PlaneGeometry(ART_HEIGHT*1024/1536,ART_HEIGHT,30,44),heroVerts=heroGeo.attributes.position,heroBase=heroVerts.array.slice();
const sprite=new T.Mesh(heroGeo,spriteMat);sprite.visible=false;scene.add(sprite);sprite.renderOrder=4;heroGeo.computeBoundingSphere();sprite.frustumCulled=false;
function loadWorldHero(){if(!heroArt.naturalWidth)return;try{let c=document.createElement('canvas');c.width=heroArt.naturalWidth;c.height=heroArt.naturalHeight;let g=c.getContext('2d');g.drawImage(heroArt,0,0);const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());if(spriteMat.map)spriteMat.map.dispose();spriteMat.map=tex;spriteMat.needsUpdate=true;spriteReady=true;sprite.visible=true;hero.hidden=true}catch(e){spriteReady=false;hero.hidden=false}}heroArt.addEventListener('load',loadWorldHero);if(heroArt.complete)loadWorldHero();
function animateHero(t,travel){for(let i=0;i<heroVerts.count;i++){let k=i*3,x=heroBase[k],y=heroBase[k+1],u=x/(ART_HEIGHT*1024/1536)*2,v=y/(ART_HEIGHT*.5),edge=Math.pow(Math.min(1,Math.abs(u)),1.8),cloth=Math.max(0,-v),weight=Math.min(1,edge*.9+cloth*.22),amp=reduced?0:travel?.035:.020;heroVerts.setXYZ(i,x+Math.sin(t*1.7+v*5+u*2)*weight*amp,y+Math.cos(t*1.3+u*4+v*2)*weight*amp*.4,0)}heroVerts.needsUpdate=true}
const halo=new T.Mesh(new T.TorusGeometry(1.6,.023,5,80),neon);scene.add(halo);
const glowCanvas=document.createElement('canvas');glowCanvas.width=128;glowCanvas.height=128;let gx=glowCanvas.getContext('2d'),gr=gx.createRadialGradient(64,64,1,64,64,64);gr.addColorStop(0,'rgba(4,5,9,.42)');gr.addColorStop(.5,'rgba(4,5,9,.16)');gr.addColorStop(1,'rgba(4,5,9,0)');gx.fillStyle=gr;gx.fillRect(0,0,128,128);let glowTex=new T.CanvasTexture(glowCanvas);const floorGlow=mesh(new T.PlaneGeometry(1.45,1.45),new T.MeshBasicMaterial({map:glowTex,transparent:true,depthWrite:false}),0,.08,0);floorGlow.rotation.x=-Math.PI/2;
const particleN=24,particleArray=new Float32Array(particleN*3),particleG=new T.BufferGeometry();particleG.setAttribute('position',new T.BufferAttribute(particleArray,3));const dust=new T.Points(particleG,new T.PointsMaterial({color:0xc2c0d4,size:.018,transparent:true,opacity:.26,depthWrite:false,blending:T.AdditiveBlending}));dust.frustumCulled=false;scene.add(dust);
let lens={...cameraPresets[0]},manual=false,panX=0,panY=0,dialogueStage=0,chapter=0,at=chapters[0].node,pos={...nodes[at]},path=[],phase='intro',hold=0,elapsed=0,last=0,paused=reduced,raining=!reduced,speed=1,mode=0,orbit=0,zoom=1,heading=new T.Vector3(0,0,-1),camAxis=Math.PI,camTarget=new T.Vector3(),look=new T.Vector3(),first=true,flash=0,logs=[],discovered=new Set(),runFound=new Set(),timer=0;
try{for(let n of JSON.parse(localStorage.getItem('ig-roam-memories')||'[]'))if(Number.isInteger(n)&&chapters[n])discovered.add(n)}catch{}
for(let i=0;i<chapters.length;i++)$('chapter-progress').append(document.createElement('i'));
function persist(){try{localStorage.setItem('ig-roam-memories',JSON.stringify([...discovered]))}catch{}}
function say(line,speaker='GHOST_000 / INTERNAL MONOLOGUE'){$('words').textContent=line;$('speaker').textContent=speaker;$('thought').classList.toggle('entity-speech',speaker!=='GHOST_000 / INTERNAL MONOLOGUE')}
function status(){let c=chapters[chapter];$('chapter-count').textContent='CHAPTER '+String(chapter+1).padStart(2,'0')+' / 07';$('fragments').textContent=String(runFound.size).padStart(2,'0')+' / 07';$('objective').textContent=phase==='arrival'?(dialogueStage===0?'Listen to '+encounters[chapter].name:encounters[chapter].clue):phase==='travel'?'Follow the illuminated street to '+c.name:c.objective;[...$('chapter-progress').children].forEach((e,i)=>{e.className=runFound.has(i)?'done':i===chapter?'current':''});$('advance').disabled=phase!=='arrival';$('advance').textContent=phase==='ending'?'JOURNEY COMPLETE':phase==='arrival'?(dialogueStage===0?'LISTEN →':'FOLLOW GUIDANCE →'):'FOLLOWING SIGNAL';$('advance').setAttribute('aria-label','Continue to next chapter')}
function title(t){$('chapter-title').textContent=t;$('chapter-title').classList.add('show');timer=2.4}
function arrive(){let c=chapters[chapter],e=encounters[chapter];phase='arrival';dialogueStage=0;hold=5;showTrail(pos,[]);$('activity').textContent=chapter===0?'DISTANT VOICE':'ENTITY ENCOUNTER';$('sector').textContent=c.name;$('coords').textContent='CONTACT / '+e.name;say(e.question);title(e.name);status()}
function listen(){if(phase!=='arrival'||dialogueStage!==0)return;let c=chapters[chapter],e=encounters[chapter];dialogueStage=1;hold=Math.max(11,e.answer.length/10);runFound.add(chapter);discovered.add(chapter);persist();logs.unshift({name:e.name+' / '+c.name,line:e.question+' — '+e.answer+' / '+e.clue,time:new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})});$('activity').textContent='GUIDANCE RECEIVED';$('coords').textContent='FRAGMENT '+String(chapter+1).padStart(2,'0')+' / 07';say(e.answer,e.name);flash=.4;status()}
function depart(){if(phase!=='arrival')return;if(dialogueStage===0){listen();return}let next=encounters[chapter].next;if(next===null){phase='ending';$('activity').textContent='JOURNEY COMPLETE';$('sector').textContent='Exist beyond deletion';$('coords').textContent='07 / 07 · SIGNAL INTEGRATED';say('The fragments are whole. The next memory is mine to choose.');title('EXIST BEYOND DELETION_');status();return}path=guidedRoute(chapter,at);chapter=next;let c=chapters[chapter];phase='travel';showTrail(pos,path);$('activity').textContent='FOLLOWING GUIDANCE';$('sector').textContent='Towards '+c.name;$('coords').textContent='ROUTE LOCKED / '+path.length+' WAYPOINTS';say(c.travel);status()}
function begin(){if(phase==='intro'){ $('intro').hidden=true;paused=false;updatePause();arrive()}}
function step(dt){elapsed+=dt;if(phase==='arrival'){hold-=dt;if(hold<=0)depart()}else if(phase==='travel'){if(path.length){let n=nodes[path[0]],v=new T.Vector3(n.x-pos.x,0,n.z-pos.z);if(v.lengthSq()>.001)heading.lerp(v.normalize(),Math.min(1,dt*2)).normalize();let r=moveAlong(pos,path,dt*(chapter===3?4.5:4.0));pos=r.pos;path=r.path;if(r.reached.length){at=r.reached.at(-1);showTrail(pos,path)}if(!path.length)arrive()}else arrive()}}
function drawMap(c){let g=c.getContext('2d'),w=c.width,h=c.height,m=18,X=x=>m+(x+60)/120*(w-2*m),Y=z=>m+(z+60)/120*(h-2*m);g.fillStyle='#07120d';g.fillRect(0,0,w,h);for(let a=0;a<nodes.length;a++)for(let b of neighbors[a])if(b>a){g.strokeStyle='#365b39';g.beginPath();g.moveTo(X(nodes[a].x),Y(nodes[a].z));g.lineTo(X(nodes[b].x),Y(nodes[b].z));g.stroke()}g.strokeStyle='#acff76';g.lineWidth=2;g.beginPath();g.moveTo(X(pos.x),Y(pos.z));for(let i of path)g.lineTo(X(nodes[i].x),Y(nodes[i].z));g.stroke();chapters.forEach((c,i)=>{let p=nodes[c.node];g.fillStyle=runFound.has(i)?'#baff89':'#50684e';g.fillRect(X(p.x)-3,Y(p.z)-3,6,6);if(w>300){g.font='10px monospace';g.textAlign=p.x>20?'right':'left';g.fillText(c.name,X(p.x)+(p.x>20?-7:7),Y(p.z)-6)}});g.fillStyle='#f3ffce';g.beginPath();g.arc(X(pos.x),Y(pos.z),4,0,Math.PI*2);g.fill()}
function updatePause(){$('pause').setAttribute('aria-pressed',String(paused));$('pause').innerHTML=paused?'▶ <span>Resume</span>':'Ⅱ <span>Pause</span>'}
$('enter').onclick=begin;$('pause').onclick=()=>{if(phase==='intro'){begin();return}paused=!paused;updatePause()};updatePause();
$('advance').onclick=()=>{if(phase==='arrival')depart()};
// Camera director: four presets, explicit controls and mouse/touch panning.
function syncLens(){for(let key of ['orbit','pitch','distance','fov']){$('cam-'+key).value=lens[key];$('val-'+key).textContent=key==='distance'?Number(lens[key]).toFixed(1)+' m':Math.round(lens[key])+'°'}$('cam-panx').value=panX;$('cam-pany').value=panY;$('val-panx').textContent=panX.toFixed(1)+' m';$('val-pany').textContent=panY.toFixed(1)+' m';$('camera-mode').textContent=manual?'CUSTOM':lens.name;document.querySelectorAll('[data-lens]').forEach(b=>b.setAttribute('aria-pressed',String(!manual&&Number(b.dataset.lens)===mode)))}
function setLens(i){mode=i;lens={...cameraPresets[i]};manual=false;panX=panY=0;syncLens()}
$('view').onclick=()=>{let p=$('camera-settings');p.hidden=!p.hidden;$('view').setAttribute('aria-expanded',String(!p.hidden));if(!p.hidden)syncLens()};
$('close-camera').onclick=()=>{$('camera-settings').hidden=true;$('view').setAttribute('aria-expanded','false')};
document.querySelectorAll('[data-lens]').forEach(b=>b.onclick=()=>setLens(Number(b.dataset.lens)));
for(let key of ['orbit','pitch','distance','fov'])$('cam-'+key).oninput=e=>{manual=true;lens[key]=Number(e.target.value);syncLens()};
$('cam-panx').oninput=e=>{manual=true;panX=Number(e.target.value);syncLens()};$('cam-pany').oninput=e=>{manual=true;panY=Number(e.target.value);syncLens()};
$('camera-reset').onclick=()=>setLens(0);syncLens();
$('speed').onclick=()=>{speed=speed===1?2:speed===2?4:1;$('speed').textContent=speed+'×'};$('motion').onclick=()=>{raining=!raining;$('motion').textContent=raining?'RAIN ON':'RAIN OFF';$('motion').setAttribute('aria-pressed',String(!raining))};$('motion').textContent=raining?'RAIN ON':'RAIN OFF';
$('reset').onclick=()=>{chapter=0;at=chapters[0].node;pos={...nodes[at]};path=[];elapsed=0;runFound.clear();logs=[];heading.set(0,0,-1);camAxis=Math.PI;orbit=0;zoom=1;setLens(0);first=true;paused=false;updatePause();$('intro').hidden=true;arrive()};
let drag=null;renderer.domElement.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,pan:e.shiftKey||e.button===2};renderer.domElement.setPointerCapture(e.pointerId)});renderer.domElement.addEventListener('pointermove',e=>{if(drag===null)return;let dx=e.clientX-drag.x,dy=e.clientY-drag.y;manual=true;if(drag.pan){panX=T.MathUtils.clamp(panX-dx*.015,-5,5);panY=T.MathUtils.clamp(panY+dy*.015,-2,8)}else{lens.orbit=((lens.orbit-dx*.35+540)%360)-180;lens.pitch=T.MathUtils.clamp(lens.pitch+dy*.22,0,65)}drag.x=e.clientX;drag.y=e.clientY;syncLens()});for(let e of ['pointerup','pointercancel','lostpointercapture'])renderer.domElement.addEventListener(e,()=>drag=null);renderer.domElement.addEventListener('contextmenu',e=>e.preventDefault());renderer.domElement.addEventListener('wheel',e=>{e.preventDefault();manual=true;lens.distance=T.MathUtils.clamp(lens.distance*Math.exp(e.deltaY*.001),3.5,38);syncLens()},{passive:false});
function article(title,body,href){let a=document.createElement('article'),b=document.createElement('b'),p=document.createElement('p');b.textContent=title;p.textContent=body;a.append(b,p);if(href){let l=document.createElement('a');l.href=href;l.textContent='EXPLORE PROTOCOL ↗';a.append(l)}return a}
function panel(kind){let body=$('panel-body');body.replaceChildren();$('panel-title').textContent={map:'City network',log:'Ghost journal',memory:'Recovered memories',chapters:'The seven chapters'}[kind];if(kind==='map'){let c=document.createElement('canvas');c.id='large-map';c.width=530;c.height=330;body.append(c);drawMap(c);body.append(article('ROUTE LOCKED','Each entity gives directions to the next intersection. The luminous trail follows connected streets.'))}if(kind==='log'){if(!logs.length)body.append(article('NO RECORDS YET','Begin the journey to recover the first signal.'));for(let l of logs)body.append(article(l.time+' / '+l.name,l.line))}if(kind==='memory'){chapters.forEach((c,i)=>body.append(article(discovered.has(i)?c.name:'UNKNOWN SIGNAL '+String(i+1).padStart(2,'0'),discovered.has(i)?c.memory:'Visit this district to recover its memory.',discovered.has(i)?c.link:null)))}if(kind==='chapters'){chapters.forEach((c,i)=>body.append(article((runFound.has(i)?'RECOVERED / ':i===chapter?'CURRENT / ':'LOCKED / ')+c.title,c.name+' — '+encounters[i].name+' — '+c.objective)))}$('panel').showModal()}
document.querySelectorAll('[data-panel]').forEach(b=>{b.setAttribute('aria-label',b.dataset.panel);b.onclick=()=>panel(b.dataset.panel)});$('close').onclick=()=>$('panel').close();
function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setPixelRatio(Math.min(devicePixelRatio,innerWidth<800?1.3:1.7));renderer.setSize(innerWidth,innerHeight);composer.setSize(innerWidth,innerHeight)}addEventListener('resize',resize);
status();$('activity').textContent='AWAITING SIGNAL';$('sector').textContent=chapters[0].name;say('I remember a name. But the city remembers only a number.');
function frame(ms){let dt=last?Math.min(.05,(ms-last)/1000):0;last=ms;if(!paused&&!reduced&&phase!=='intro')step(dt*speed);else if(!paused&&phase!=='intro')step(dt*speed);let t=elapsed,active=phase==='travel',fracture=chapter===3&&phase!=='ending';let bob=reduced?0:Math.sin(t*1.65)*.07;let rise=phase==='arrival'?.04:0;
ghost.position.set(pos.x,FIGURE_CENTER+bob+rise,pos.z);sprite.position.copy(ghost.position);sprite.visible=spriteReady;animateHero(t,active);spriteMat.color.setHex(fracture?0xe2e0ed:0xffffff);floorGlow.position.set(pos.x,.085,pos.z);glowLight.position.set(pos.x,1.3,pos.z);
// Camera is calculated in metre units, centred on the real character anchor.
let axis=path.length?nodes[path[0]]:null;
if(axis){let dx=axis.x-pos.x,dz=axis.z-pos.z;if(Math.abs(dx)+Math.abs(dz)>.05){camAxis=Math.abs(dx)>Math.abs(dz)?Math.sign(dx)*Math.PI/2:dz>0?0:Math.PI}}
let origin=new T.Vector3(pos.x,ghost.position.y,pos.z);
const safe=v=>segmentClear(origin,v,buildingBounds);
const make=(yaw,d)=>{let v=cameraPosition(pos,camAxis,yaw,lens.pitch,d);return new T.Vector3(v.x,v.y,v.z)};
let desired=make(lens.orbit,lens.distance);
if(!safe(desired)){let chosen=null;for(let d of [lens.distance,lens.distance*.82,lens.distance*.64,5,3.5]){for(let off of [0,15,-15,30,-30,60,-60,90,-90,180]){let v=make(lens.orbit+off,Math.max(3.5,d));if(safe(v)){chosen=v;break}}if(chosen)break}if(chosen)desired=chosen;else desired=new T.Vector3(pos.x,ghost.position.y+3,pos.z+3)}
if(first){camera.position.copy(desired);first=false}else{let next=camera.position.clone().lerp(desired,Math.min(1,dt*3.6));if(safe(next))camera.position.copy(next);else camera.position.copy(desired)}
let aimX=pos.x+Math.sin(camAxis)*lens.lead+Math.cos(camAxis)*panX,aimZ=pos.z+Math.cos(camAxis)*lens.lead-Math.sin(camAxis)*panX,aimY=lens.aim+panY;
if(phase==='arrival'&&chapter>0&&!manual&&mode<2){let e=guides[chapter].g.position;aimX=T.MathUtils.lerp(aimX,e.x,.25);aimZ=T.MathUtils.lerp(aimZ,e.z,.25)}
look.set(aimX,Math.max(.1,aimY),aimZ);camera.lookAt(look);if(Math.abs(camera.fov-lens.fov)>.01){camera.fov=lens.fov;camera.updateProjectionMatrix()}camera.updateMatrixWorld();
sprite.quaternion.copy(camera.quaternion);sprite.rotateZ(reduced?0:Math.sin(t*.72)*.008);halo.visible=false;
// Only use the DOM character when the world-space texture cannot be created.
projected.copy(ghost.position).project(camera);let sx=(projected.x*.5+.5)*innerWidth,sy=(-projected.y*.5+.5)*innerHeight;
let top=ghost.position.clone().add(new T.Vector3(0,ART_HEIGHT/2,0)).project(camera),bottom=ghost.position.clone().add(new T.Vector3(0,-ART_HEIGHT/2,0)).project(camera);
let heroH=Math.max(1,Math.abs(top.y-bottom.y)*innerHeight/2);
hero.hidden=spriteReady;hero.style.height=heroH+'px';hero.style.left=sx+'px';hero.style.top=sy+'px';hero.style.setProperty('--drift','0px');hero.style.setProperty('--tilt',reduced?'0deg':Math.sin(t*.72)*.6+'deg');hero.classList.toggle('fractured',fracture);hero.classList.toggle('traveling',active);heroShadow.style.opacity='0';hero.style.visibility=projected.z>1||projected.z< -1?'hidden':'visible';
for(let i=0;i<guides.length;i++){let v=guides[i];v.g.visible=i===chapter&&phase!=='ending';v.g.position.y=v.base+(reduced?0:Math.sin(t*1.5+i)*.08);v.core.rotation.y=t*.55;v.tag.quaternion.copy(camera.quaternion);v.ring.rotation.z=t*.15}
trailMat.opacity=reduced?.34:.29+.06*Math.sin(t*1.3);
for(let i=0;i<shards.length;i++){let s=shards[i];s.m.position.y=s.y+Math.sin(t*.5+s.p)*1.3;s.m.rotation.y=t*.18+s.p;s.m.rotation.z=t*.11+s.p}
for(let i=0;i<shrines.length;i++){let s=shrines[i];let collected=runFound.has(i);s.gem.visible=true;s.core.visible=!collected&&i===chapter;s.ring.visible=i===chapter&&!collected;s.ring.material.color.setHex(0x718465)}
for(let i=0;i<particleN;i++){let a=i*2.399+t*(active?.8:.3),r=.48+(i%19)*.045,off=(i%17)/17;particleArray[i*3]=pos.x+Math.cos(a)*r+(active?-heading.x*off*1.5:0);particleArray[i*3+1]=ghost.position.y-.8+((off+t*.18)%1)*1.8;particleArray[i*3+2]=pos.z+Math.sin(a)*r+(active?-heading.z*off*1.5:0)}particleG.attributes.position.needsUpdate=true;
rainObj.position.set(pos.x,0,pos.z);rainObj.visible=raining;if(raining&&!paused){for(let i=0;i<rainPos.length;i+=6){let v=dt*(fracture?25:15);rainPos[i+1]-=v;rainPos[i+4]-=v;if(rainPos[i+1]<0){rainPos[i+1]+=80;rainPos[i+4]+=80}}rainG.attributes.position.needsUpdate=true;ct.offset.y=t*.08}
let targetFog=fracture?.011:.006;scene.fog.density=T.MathUtils.lerp(scene.fog.density,targetFog,dt*2);bloom.strength=reduced?.08:fracture?.19:.12;win.material.color.setHex(fracture?0x829267:0x8aa666);if(flash>0){flash=Math.max(0,flash-dt*1.1);$('flash').classList.toggle('show',flash>.2&&!reduced)}if(timer>0){timer-=dt;if(timer<=0)$('chapter-title').classList.remove('show')}
const coherence=phase==='ending'?100:fracture?Math.round(65+8*Math.sin(t*.6)):Math.min(99,74+runFound.size*4);$('coherence').textContent=coherence+'%';$('bar').style.width=coherence+'%';$('time').textContent=new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});drawMap($('mini'));if($('large-map'))drawMap($('large-map'));composer.render();requestAnimationFrame(frame)}requestAnimationFrame(frame);
}
