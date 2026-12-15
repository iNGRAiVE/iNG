// Units are metres; SVG character silhouette occupies approximately 85% of its plane.
export const FIGURE_HEIGHT=1.7;
export const ART_HEIGHT=2.0;
export const HOVER_CLEARANCE=.35;
export const FIGURE_CENTER=HOVER_CLEARANCE+ART_HEIGHT*.5-.12;
export const cameraPresets=[
 {name:'STREET',distance:8.2,pitch:13,fov:62,lead:3.1,aim:2.6,orbit:16},
 {name:'CINEMATIC',distance:12.5,pitch:19,fov:54,lead:3.8,aim:3.3,orbit:26},
 {name:'PORTRAIT',distance:4.8,pitch:9,fov:48,lead:.4,aim:1.45,orbit:155},
 {name:'SKYLINE',distance:29,pitch:36,fov:65,lead:7,aim:8,orbit:12}
];
export function projectedHeight(distance,fov,screenHeight,height=ART_HEIGHT){return screenHeight*height/(2*distance*Math.tan(fov*Math.PI/360))}
export function cameraPosition(pos,axis,orbit,pitch,distance){let a=axis+Math.PI+orbit*Math.PI/180,p=pitch*Math.PI/180,h=Math.cos(p)*distance;return {x:pos.x+Math.sin(a)*h,y:FIGURE_CENTER+Math.sin(p)*distance,z:pos.z+Math.cos(a)*h}}
export function segmentClear(from,to,bounds,padding=.4){for(let k=0;k<=40;k++){let f=k/40,x=from.x+(to.x-from.x)*f,y=from.y+(to.y-from.y)*f,z=from.z+(to.z-from.z)*f;if(bounds.some(b=>y<b.h+.4&&y>-.5&&Math.abs(x-b.x)<b.w/2+padding&&Math.abs(z-b.z)<b.d/2+padding))return false}return true}
