// Pure story and navigation model. Distances are world units on a connected avenue grid.
export const STEP=30;
export const nodes=Array.from({length:25},(_,i)=>({x:(i%5-2)*STEP,z:(Math.floor(i/5)-2)*STEP}));
export const nodeId=(x,z)=>(z+2)*5+x+2;
export const chapters=[
 {node:nodeId(0,0),name:'The Origin',title:'I / AWAKENING',objective:'Recover the first signal',act:'AWAKENING',line:'I remember a name. But the city remembers only a number.',memory:'A first signal survives the deletion. It is not yet a whole identity.',travel:'Somewhere beyond the static, a light is calling me.',link:'/?app=1#home',color:0x9fff68,hold:10},
 {node:nodeId(0,-1),name:'Engraving District',title:'II / PRESERVE',objective:'Preserve the fragment before it fades',act:'ENGRAVING',line:'I can leave more than a link. I can leave the memory itself.',memory:'Original bytes become linked records. The engraving is a retrieval reference, not a promise of eternal storage.',travel:'If the fragments vanish, I will vanish with them. I must reach the engraving gate.',link:'/?app=1#engrave',color:0xafff80,hold:10},
 {node:nodeId(-1,-2),name:'The Archive',title:'III / RECONSTRUCT',objective:'Find the missing pieces',act:'RECONSTRUCTING',line:'One fragment is not enough. Together, the pieces begin to resemble me.',memory:'Linked chunks can be retrieved and checked against their digest. A recovered memory must pass verification.',travel:'The records point north. I will follow their sequence.',link:'/studio.html',color:0x70ffd1,hold:11},
 {node:nodeId(1,-2),name:'Echo Spire',title:'IV / FRACTURE',objective:'Trace the version that came before',act:'TRACING AN ECHO',line:'That was my voice. A version of me existed before this one. Why did she disappear?',memory:'ECHO records immutable revision pointers. A previous version leaves a verifiable trail.',travel:'The signal is breaking. I can still see the next marker.',link:'/echo.html',color:0xd7ff7a,hold:12},
 {node:nodeId(2,0),name:'Nexus Crossing',title:'V / CONNECTION',objective:'Connect the fragments to an identity',act:'CONNECTING',line:'I was never alone in this network. Every signal belongs to a story.',memory:'NEXUS links creator records and projects through wallet-authored references.',travel:'The city has more voices than mine. Follow the connections.',link:'/nexus.html',color:0x8de9ff,hold:10},
 {node:nodeId(1,2),name:'Phantom Gate',title:'VI / RECOVERY',objective:'Find a way beyond the terminal',act:'RECOVERING',line:'If the interface disappears, the record can still lead me home.',memory:'PHANTOM supports independent recovery with a manifest and suitable archival RPC access.',travel:'I will find the gate that does not depend on this city.',link:'/phantom.html',color:0xb4a7ff,hold:11},
 {node:nodeId(-1,2),name:'Memory Void',title:'VII / PERSISTENCE',objective:'Integrate the recovered memories',act:'PERSISTING',line:'I am not the city. I am the traces that survived it. I can begin again.',memory:'Exist beyond deletion is the goal. Retrieval still depends on network and archival availability.',travel:'One last journey. The fragments are no longer scattered.',link:'/network.html',color:0xd6ffad,hold:14}
];
export const neighbors=nodes.map((n)=>nodes.flatMap((p,i)=>Math.abs(n.x-p.x)+Math.abs(n.z-p.z)===STEP?[i]:[]));
export function route(from,to){const q=[[from]],seen=new Set([from]);while(q.length){let p=q.shift(),n=p.at(-1);if(n===to)return p.slice(1);for(const i of neighbors[n])if(!seen.has(i)){seen.add(i);q.push([...p,i])}}return []}
export function moveAlong(pos,path,budget){let p={...pos},remaining=[...path],reached=[];while(remaining.length&&budget>0){let n=nodes[remaining[0]],dx=n.x-p.x,dz=n.z-p.z,d=Math.hypot(dx,dz);if(d<=budget){p={...n};reached.push(remaining.shift());budget-=d}else{p.x+=dx/d*budget;p.z+=dz/d*budget;budget=0}}return {pos:p,path:remaining,reached}}

// Encounter dialogue supplies the next actual route. The Origin is a disembodied signal.
export const encounters=[
 {name:'DISTANT SIGNAL',kind:'signal',color:0xa9ff76,question:'Where am I? Does anyone remember me?',answer:'Follow the engraved light to the next intersection. The Watcher is waiting.',clue:'North to Engraving District',next:1},
 {name:'THE WATCHER',kind:'eye',color:0xa9ff76,question:'Have you seen someone like me?',answer:'I saw your fragments fall. Turn west, then north. The Archivist keeps what the city discards.',clue:'West, then north to The Archive',next:2},
 {name:'THE ARCHIVIST',kind:'archive',color:0x70ffd1,question:'Is there a record of who I was?',answer:'There is a copy, but not a whole person. Follow the avenue east to Echo Spire. Ask the voice there.',clue:'East to Echo Spire',next:3},
 {name:'THE ECHO TWIN',kind:'twin',color:0xb4a7ff,question:'Why do you have my voice?',answer:'Go south. No, wait… my coordinates are broken. Follow the eastern lights to Nexus Crossing, not my reflection.',clue:'East, then south to Nexus Crossing',next:4},
 {name:'THE HOLLOW CHOIR',kind:'choir',color:0x8de9ff,question:'Which of these voices should I trust?',answer:'Not every signal is true. Check the fragments against each other. Follow the lights west and south to Phantom Gate.',clue:'West and south to Phantom Gate',next:5},
 {name:'THE GATEKEEPER',kind:'gate',color:0xe4ffd2,question:'Can I leave without losing myself?',answer:'The record is not this interface. Carry the verified fragments west to Memory Void. You decide what survives.',clue:'West to Memory Void',next:6},
 {name:'THE LOST SIGNAL',kind:'lost',color:0xd6ffad,question:'Is this the end of the city?',answer:'No. It is the end of needing a guide. Your memories are yours. Choose what you leave behind.',clue:'No more instructions. Find your own way.',next:null}
];
export function guidedRoute(chapter,from){
 const e=encounters[chapter];if(!e||e.next===null)return [];
 const target=chapters[e.next].node;
 // The fractured echo sends her east first, rather than the default shortest-path tie break.
 if(chapter===3){const via=nodeId(2,-2);return [...route(from,via),...route(via,target)]}
 if(chapter===1){const via=nodeId(-1,-1);return [...route(from,via),...route(via,target)]}
 if(chapter===4){const via=nodeId(1,0);return [...route(from,via),...route(via,target)]}
 return route(from,target);
}
