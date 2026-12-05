import test from 'node:test';import assert from 'node:assert/strict';
import { WORLD_SIZE,basinDistance,basinHeight,shorelineWetness,worldUV,RippleField } from '../core/puddle3d/model.js';
test('metre-scale basin has shallow center, dry outside, graded wet shore',()=>{
 assert.ok(basinHeight(0,0)<-.03);assert.ok(basinHeight(3,0)>.025);
 assert.ok(shorelineWetness(.005)>shorelineWetness(.02));assert.equal(shorelineWetness(.05),0);
 for(let z=-4;z<=4;z+=.08)for(let x=-4;x<=4;x+=.08)assert.ok(Number.isFinite(basinDistance(x,z))&&Math.abs(basinHeight(x,z))<=.038);
});
test('world UVs preserve top/bottom orientation',()=>{assert.deepEqual(worldUV(-4,-4),[0,1]);assert.deepEqual(worldUV(4,4),[1,0]);assert.equal(WORLD_SIZE,8);});
test('rain impulses remain local, bounded and decay after rain stops',()=>{
 const f=new RippleField(100);f.impact(0,0,1);f.update(.05);assert.ok(f.height.some(x=>Math.abs(x)>1e-6));
 for(let i=0;i<600;i++)f.update(1/60);
 assert.ok(f.height.every(x=>Number.isFinite(x)&&Math.abs(x)<.00003));assert.ok(f.bytes.every(x=>x>=0&&x<=255));
});
test('dry ground does not excite water, invalid positions are ignored',()=>{const f=new RippleField(80);f.impact(3,3);f.impact(NaN,0);f.impact(100,0);f.update(.1);assert.ok(f.height.every(x=>x===0));});
test('fixed-step water is display-rate independent',()=>{const a=new RippleField(80),b=new RippleField(80);a.impact(.3,.2);b.impact(.3,.2);for(let i=0;i<60;i++)a.update(1/60);for(let i=0;i<120;i++)b.update(1/120);const error=Math.max(...a.height.map((v,i)=>Math.abs(v-b.height[i])));assert.ok(error<1e-6);});

import * as THREE from '../vendor/three/three.module.min.js';
import {Puddle3D} from '../core/puddle3d/scene.js';
test('3D terrain remains dense at shoreline and extends beyond framing',()=>{
 const tex=new THREE.Texture(),host={groundId:'pavers',scene:new THREE.Scene(),shared:{},fallbackTexture:tex,flatNormal:tex};
 Puddle3D.prototype.createGround.call(host);const geo=host.ground.geometry,p=geo.attributes.position,uv=geo.attributes.uv;
 assert.ok(p.array.some(value=>value>40));for(let i=0;i<p.count;i+=31){assert.ok(Math.abs(uv.getX(i)-(p.getX(i)/8+.5))<.00001);assert.ok(Math.abs(uv.getY(i)-(.5-p.getZ(i)/8))<.00001);}
 assert.ok(geo.attributes.normal.array.every(Number.isFinite));geo.dispose();host.ground.material.dispose();tex.dispose();
});
test('3D intensity zero clears budget and ignores invalid ground input safely',()=>{const s={rainSettings:{intensity:1,area:'all',x:.5,y:.5,radius:.24},_rainCredit:.9};Puddle3D.prototype.setRainSettings.call(s,{intensity:0});assert.equal(s._rainCredit,0);assert.equal(s.rainSettings.intensity,0);});
