import {basinHeight,WORLD_SIZE} from './model.js';
/** A deliberate tap, not a drag/hold or a restored-UI gesture. */
export function isTapGesture(start,end){
 if(!start||!end||start.id!==end.id||end.time<start.time||end.time-start.time>800)return false;
 if(![start.x,start.y,start.time,end.x,end.y,end.time].every(Number.isFinite))return false;
 return Math.hypot(end.x-start.x,end.y-start.y)<=8;
}
export function isManualWaterPoint(point,waterLevel=0){
 return Boolean(point&&Number.isFinite(point.x)&&Number.isFinite(point.z)&&Number.isFinite(waterLevel)&&Math.abs(point.x)<WORLD_SIZE/2&&Math.abs(point.z)<WORLD_SIZE/2&&waterLevel-basinHeight(point.x,point.z)>.004);
}
export const MANUAL_DEMO=Object.freeze([
 Object.freeze({time:.45,x:.45,z:-.12,strength:1.8}),
 Object.freeze({time:2.00,x:-.55,z:.40,strength:1.8}),
 Object.freeze({time:3.55,x:0,z:-.20,strength:1.8})
]);
export function bindManualDrops(scene,{now=()=>performance.now(),onResult=()=>{}}={}){
 let start=null;const canvas=scene.canvas;
 const down=e=>{start=null;if(!scene.look?.manual||e.isPrimary===false||(e.button??0)!==0)return;start={id:e.pointerId,x:e.clientX,y:e.clientY,time:now()};};
 const up=e=>{const from=start;start=null;if(!scene.look?.manual)return;const end={id:e.pointerId,x:e.clientX,y:e.clientY,time:now()};if(!isTapGesture(from,end))return;const r=canvas.getBoundingClientRect();onResult(scene.manualDropAtScreen(e.clientX-r.left,e.clientY-r.top));};
 const cancel=()=>{start=null;};
 canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',cancel);canvas.addEventListener('pointerleave',cancel);
 return ()=>{cancel();canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointerup',up);canvas.removeEventListener('pointercancel',cancel);canvas.removeEventListener('pointerleave',cancel);};
}
