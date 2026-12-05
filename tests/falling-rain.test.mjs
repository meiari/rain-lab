import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FallingRain} from '../core/puddle3d/falling-rain.js';
import {Puddle3D} from '../core/puddle3d/scene.js';
import * as THREE from '../vendor/three/three.module.min.js';
test('a visible falling segment descends before exactly one impact at the same location',()=>{
 const rain=new FallingRain();rain.spawn(.5,-.3,0,.8,.5);const y=rain.positions[1],hits=[];
 rain.advance(.1,(...args)=>hits.push(args));assert.equal(hits.length,0);assert.ok(rain.positions[1]<y);assert.ok(rain.positions[4]>rain.positions[1]);
 for(let i=0;i<60;i++)rain.advance(1/60,(...args)=>hits.push(args));
 assert.equal(hits.length,1);assert.equal(rain.count,0);assert.ok(Math.abs(hits[0][0]-.5)<1e-6);assert.ok(Math.abs(hits[0][1]+.3)<1e-6);
});
test('the bounded pool keeps fixed buffers and rejects invalid input',()=>{
 const r=new FallingRain(16),state=r.state,positions=r.positions;
 assert.equal(r.spawn(NaN,0,0),false);
 for(let i=0;i<200;i++)r.spawn(i,0,0);assert.equal(r.count,16);
 for(let t=0;t<120;t++){r.advance(1/60,()=>{});r.spawn(0,0,0);}
 assert.equal(r.state,state);assert.equal(r.positions,positions);assert.ok(r.positions.every(Number.isFinite));assert.ok(r.count<=16);
});
test('pause holds trajectories, zero rainfall clears old drops without late impacts',()=>{
 const r=new FallingRain();r.spawn(0,0,0);const before=Array.from(r.positions);r.advance(0,()=>assert.fail());assert.deepEqual(Array.from(r.positions),before);
 const s={rainSettings:{intensity:1,area:'all',x:.5,y:.5,radius:.24},_rainCredit:.5,fallingRain:r,rainGeometry:new THREE.BufferGeometry()};
 Puddle3D.prototype.setRainSettings.call(s,{intensity:0});assert.equal(r.count,0);assert.equal(s.rainGeometry.drawRange.count,0);r.advance(1,()=>assert.fail());
});
test('mesh uses the actual trajectory buffer, depth-tested final-pass ribbons, and safe cleanup',()=>{
 const s={scene:new THREE.Scene()};Puddle3D.prototype.createFallingRain.call(s);
 assert.equal(s.rainPosition.array,s.fallingRain.ribbonPositions);assert.equal(s.rainMaterial.depthWrite,false);assert.equal(s.rainMaterial.depthTest,true);assert.equal(s.rainMaterial.isShaderMaterial,true);assert.equal(s.rainMaterial.toneMapped,true);assert.equal(s.rainLines.isMesh,true);
 const code=readFileSync(new URL('../core/puddle3d/scene.js',import.meta.url),'utf8');assert.match(code,/rainLines.visible=false/);assert.match(code,/rainLines.visible=true/);assert.match(code,/fallingRain.advance\(dt,\(x,z,strength\)=>this.impact/);assert.match(code,/rainGeometry\?\.dispose/);
 s.rainGeometry.dispose();s.rainMaterial.dispose();
});
test('water and dry-ground landing heights are retained and no double impact occurs',()=>{
 const r=new FallingRain(),hits=[];r.spawn(0,0,.03);r.spawn(1,1,-.02);r.advance(1,(...x)=>hits.push(x));r.advance(1,(...x)=>hits.push(x));assert.equal(hits.length,2);assert.equal(r.count,0);
});

test('moving a rain-area target discards trajectories aimed at the old target',()=>{
 const r=new FallingRain();r.spawn(0,0,0);const s={rainSettings:{intensity:1,area:'all',x:.5,y:.5,radius:.24},_rainCredit:.5,fallingRain:r,rainGeometry:new THREE.BufferGeometry()};
 Puddle3D.prototype.setRainSettings.call(s,{area:'spot',x:.2});assert.equal(r.count,0);assert.equal(s._rainCredit,0);assert.equal(s.rainGeometry.drawRange.count,0);
});

test('ribbons use fixed buffers, variable physical widths and exposure-based tails',()=>{
 const r=new FallingRain(16),buffers=[r.ribbonPositions,r.ribbonRadii,r.ribbonUvs];
 r.spawn(0,0,0,1,0);r.spawn(1,0,0,1,1);
 assert.ok(r.ribbonRadii[6]>r.ribbonRadii[0]*2);
 assert.ok(r.positions[10]-r.positions[7]>r.positions[4]-r.positions[1]);
 assert.ok(r.positions[10]-r.positions[7]<.15);
 for(let i=0;i<120;i++){r.advance(1/60,()=>{});r.spawn(i,0,0,1,(i%17)/17);}
 [r.ribbonPositions,r.ribbonRadii,r.ribbonUvs].forEach((buffer,i)=>assert.equal(buffer,buffers[i]));
 assert.ok(r.ribbonPositions.every(Number.isFinite));assert.ok(r.ribbonRadii.every(Number.isFinite));
});

test('exposure tail clips at the surface after one contact, never passes below it',()=>{
 const r=new FallingRain(),hits=[];r.spawn(0,0,0,1,1);
 r.advance(2.1/8+.005,(...x)=>hits.push(x));
 assert.equal(hits.length,1);assert.equal(r.count,1);assert.equal(r.positions[1],0);
 assert.ok(r.positions[4]>0);r.advance(.03,(...x)=>hits.push(x));
 assert.equal(hits.length,1);assert.equal(r.count,0);
});
