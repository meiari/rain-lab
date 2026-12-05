import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import crypto from 'node:crypto';import {RippleField} from '../core/puddle3d/model.js';
const fixture=JSON.parse(fs.readFileSync(new URL('./fixtures/puddle-solver-golden.json',import.meta.url),'utf8'));
const hash=a=>crypto.createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
for(const expected of fixture.cases)test(`cached solver is byte-identical to ${fixture.sourceCommit.slice(0,8)}: ${expected.kind}`,()=>{
 const f=new RippleField(48);let seed=99;const rand=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);if(expected.kind==='shallow')f.setWaterLevel(-.024);
 for(let i=0;i<480;i++){if(expected.kind==='changing'&&i%60===0)f.setWaterLevel(-.030+i/480*.028);f.impact((rand()-.5)*3,(rand()-.5)*1.8,rand()*2);f.update(1/60);}
 for(const name of ['height','velocity','bytes','floatData'])assert.equal(hash(f[name]),expected[name],name);
});
test('damping cache is refreshed only from actual depth changes and remains finite',()=>{const f=new RippleField(32),before=f.damping.slice();f.setWaterLevel(-.02);assert.notDeepEqual(f.damping,before);assert.ok(f.damping.every(x=>Number.isFinite(x)&&x>0&&x<1));const changed=f.damping.slice();f.setWaterLevel(NaN);assert.deepEqual(f.damping,changed);});
