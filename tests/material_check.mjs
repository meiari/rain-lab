// Optional native Canvas diagnostic; not a browser UI test.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {createCanvas,loadImage}=require('@napi-rs/canvas');
import { WaterFallback } from '../core/water-fallback.js';
const make=()=>{const c=createCanvas(1,1);c.style={};return c;};
globalThis.document={createElement:make};
const load=async name=>{const im=await loadImage(`tests/output/${name}.png`);const c=createCanvas(im.width,im.height);c.getContext('2d').drawImage(im,0,0);return c;};
const [bg,env,mask]=await Promise.all(['background','environment','mask'].map(load));
const d=mask.getContext('2d').getImageData(0,0,mask.width,mask.height).data;
let transition=0;
for(let i=0;i<d.length;i+=4){assert.equal(d[i+3],255);if(d[i]>5&&d[i]<250)transition++;}
assert.ok(transition>1000,'mask has a genuinely graded, opaque shoreline');
const fallback=new WaterFallback({insertAdjacentElement(){}});
fallback.setPlates(bg,env,mask);fallback.impact(450,330,.8);fallback.impact(650,240,.7);
fallback.render({width:960,height:640},.35);
writeFileSync('tests/output/puddle-fallback-offline.png',fallback.canvas.toBuffer('image/png'));
console.log(`PASS: all mask pixels opaque, ${transition} graded shoreline pixels; fallback material render saved`);
