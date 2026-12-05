// Offline asset fixture generation; this is not a browser or DOM test.
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { createCanvas } = require('@napi-rs/canvas');
import { createBlobs } from '../core/puddle-shape.js';
import { WetnessField } from '../core/wetness-field.js';
import { paintPuddleMask } from '../core/puddle-material.js';
import { paintGroundMaterial, GROUND_MATERIALS } from '../core/ground-materials.js';
const { Scene } = await import('../v/puddle/scene.js');
let state = 103;
Math.random = () => ((state = (state * 1664525 + 1013904223) >>> 0) / 4294967296);
const w=960,h=640;const groundId=process.argv[2]??'asphalt';
const fake={groundId,width:w,height:h,wetness:new WetnessField(w,h),shoreCanvas:createCanvas(320,213),road:createCanvas(w,h),blobs:createBlobs(w,h,{count:3,scale:1.03,roughness:.9,edgeDetail:1})};
fake.groundMap=paintGroundMaterial(fake.road,w,h,groundId);
fake.wetness.absorption=GROUND_MATERIALS[groundId].absorption;
paintPuddleMask(fake.shoreCanvas.getContext("2d"),320,213,fake,26);
for(let i=0;i<1200;i++)fake.wetness.advance(1/60,{intensity:1,area:"all"});
mkdirSync('tests/output',{recursive:true});
for(const [name,width,height,method] of [['background',w,h,'paintBackground'],['environment',512,512,'paintEnvironment'],['mask',w,h,'paintMask']]) {
 const c=createCanvas(width,height); Scene.prototype[method].call(fake,c.getContext('2d'),width,height);
 writeFileSync(`tests/output/${name}.png`,c.toBuffer('image/png'));
}

writeFileSync('tests/output/material-fixture.json', JSON.stringify({id:groundId,roughness:GROUND_MATERIALS[groundId].roughness}));
