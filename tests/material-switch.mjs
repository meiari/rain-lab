// Actual Scene lifecycle and material switches with native Canvas (no browser).
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
const require=createRequire(import.meta.url);const {createCanvas}=require('@napi-rs/canvas');
import {Scene} from '../v/puddle/scene.js';
globalThis.ResizeObserver=class{observe(){}disconnect(){}};
globalThis.window={devicePixelRatio:1,location:{search:''}};
globalThis.document={createElement(){const c=createCanvas(1,1);c.style={};c.remove=()=>{};return c;}};
const main={getContext:()=>null,getBoundingClientRect:()=>({width:960,height:640}),dataset:{},insertAdjacentElement(){},addEventListener(){},removeEventListener(){},dispatchEvent(){}};
const scene=new Scene(main);scene.resize();
const geometry=scene.blobs,wetness=scene.wetness;scene.wetness.values.fill(.2);
const results=[];
for(const id of ['asphalt','concrete','pavers','asphalt']){
 const start=performance.now();scene.setGroundMaterial(id);scene.time+=.1;scene.draw();
 results.push({id,milliseconds:Math.round(performance.now()-start)});
 assert.equal(scene.blobs,geometry);assert.equal(scene.wetness,wetness);assert.ok(Math.abs(scene.wetness.values[0]-.2)<1e-6);
 writeFileSync(`tests/output/ground-${id}-fallback.png`,scene.fallback.canvas.toBuffer('image/png'));
}
assert.equal(scene.materialCache.size,3);scene.dispose();
console.log(JSON.stringify({result:'PASS',switches:results,notes:'Native CPU fixture timings, not browser/mobile performance'},null,2));
