import test from 'node:test';
import assert from 'node:assert/strict';
import {GROUND_MATERIALS,groundSample,normalizeGround,groundRandom} from '../core/ground-materials.js';
import {createBlobs} from '../core/puddle-shape.js';
import {WetnessField} from '../core/wetness-field.js';
import {normalizeRainSettings} from '../core/rain-settings.js';
test('three explicit materials and safe URL fallback',()=>{
 assert.deepEqual(Object.keys(GROUND_MATERIALS),['asphalt','concrete','pavers']);
 assert.equal(normalizeGround('external-url'),'asphalt');assert.equal(normalizeGround(null),'asphalt');
});
test('all material samples bounded, deterministic and distinct',()=>{
 const means=[];
 for(const id of Object.keys(GROUND_MATERIALS)){
  let sum=0;
  for(let i=0;i<500;i++){
   const s=groundSample(i*1.73,i*2.31,id);assert.deepEqual(s,groundSample(i*1.73,i*2.31,id));
   assert.ok(s.rgb.every(v=>Number.isFinite(v)&&v>=0&&v<=255));assert.ok(s.height>=0&&s.height<=1);sum+=s.rgb[1];
  }
  means.push(sum/500);
 }
 assert.ok(means[1]>means[0]+35);assert.ok(means[2]>means[0]+15);
});
test('paver joints are physically lower than their stone faces',()=>{
 assert.ok(groundSample(1,50,'pavers').height<groundSample(80,50,'pavers').height-.12);
});
test('comparison URLs generate identical camera-space puddle geometry',()=>{
 const create=()=>createBlobs(960,640,{count:3,scale:1.03,roughness:.9,edgeDetail:1,random:groundRandom()});
 assert.deepEqual(create(),create());
});
test('concrete wets more readily than dense asphalt under the same rainfall',()=>{
 const value=id=>{const w=new WetnessField(390,844);w.absorption=GROUND_MATERIALS[id].absorption;for(let i=0;i<1800;i++)w.advance(1/60,normalizeRainSettings());return w.sample(.5,.5)};
 assert.ok(value('concrete')>value('asphalt')+.15);
});
