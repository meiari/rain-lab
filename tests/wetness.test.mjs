import test from 'node:test';
import assert from 'node:assert/strict';
import { WetnessField } from '../core/wetness-field.js';
import { normalizeRainSettings } from '../core/rain-settings.js';
import { groundNoise } from '../core/asphalt.js';
const rain = normalizeRainSettings();
const mean = field => field.values.reduce((a,b)=>a+b,0)/field.values.length;
const advance = (field, seconds, settings=rain, fps=60) => {for(let i=0;i<seconds*fps;i++)field.advance(1/fps,settings);};
test('rain saturation builds over tens of seconds and is intensity-dependent',()=>{
 const light=new WetnessField(960,640),heavy=new WetnessField(960,640);
 advance(light,30);advance(heavy,30,{...rain,intensity:2});
 assert.ok(mean(light)>.25 && mean(light)<.45);assert.ok(mean(heavy)>mean(light));
 assert.ok(mean(heavy)<.7);
});
test('stopped rain dries over minutes rather than vanishing in a few seconds',()=>{
 const f=new WetnessField(960,640);f.values.fill(.8);advance(f,5,{...rain,intensity:0});
 assert.ok(mean(f)>.78);advance(f,295,{...rain,intensity:0});assert.ok(mean(f)>.3 && mean(f)<.5);
});
test('local rain remains local, deposits diffuse, and saturation stays bounded',()=>{
 const f=new WetnessField(960,640);advance(f,60,{...rain,area:'spot',x:.5,y:.5,radius:.15,intensity:2});
 assert.ok(f.sample(.5,.5)>.6);assert.ok(f.sample(.05,.05)<.01);
 for(let i=0;i<1000;i++)f.deposit(0,0,2);advance(f,10);
 assert.ok([...f.values].every(v=>Number.isFinite(v)&&v>=0&&v<=1));
});
test('wetting integrates consistently at 30, 60 and 120Hz',()=>{
 const result=[30,60,120].map(fps=>{const f=new WetnessField(390,844);advance(f,20,rain,fps);return mean(f)});
 assert.ok(Math.max(...result)-Math.min(...result)<.001);
});
test('procedural asphalt is deterministic and finite across coordinate signs',()=>{
 for(const x of [-100,-.5,0,12.3,5000])assert.equal(groundNoise(x,.5),groundNoise(x,.5));
 assert.ok(groundNoise(-.5,42)>=0&&groundNoise(-.5,42)<=1);
});
