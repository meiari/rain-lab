import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeRainSettings, sampleRainPosition, rainArea } from '../core/rain-settings.js';
import { WaterScene } from '../core/water-scene.js';
import { CanvasScene } from '../core/scene.js';
globalThis.ResizeObserver=class { observe(){} disconnect(){} };
const canvas=()=>({getContext:()=>({}),getBoundingClientRect:()=>({width:960,height:640})});
test('clamps invalid and out-of-range public values',()=>{
 const s=normalizeRainSettings({intensity:9,x:-10,y:Infinity,radius:-1,area:'arbitrary'});
 assert.deepEqual(s,{intensity:2,x:0,y:.5,radius:.05,area:'all'});
 assert.equal(normalizeRainSettings({intensity:0}).intensity,0);
});
test('normalized spatial API survives mobile dimensions',()=>{
 const s=normalizeRainSettings({area:'spot',x:.5,y:.5,radius:.2});
 for(const [w,h] of [[390,844],[1920,1080]]) for(let i=0;i<300;i++) {
  const [x,y]=sampleRainPosition(s,w,h);assert.ok(Math.hypot(x-w*.5,y-h*.5)<=Math.min(w,h)*.2+1e-8);
 }
});
test('edge spots are bounded to viewport and area is bounded',()=>{
 const s=normalizeRainSettings({area:'spot',x:0,y:1,radius:.6});
 for(let i=0;i<100;i++){const [x,y]=sampleRainPosition(s,390,844);assert.ok(x>=0&&x<=390&&y>=0&&y<=844)}
 assert.ok(rainArea(s,390,844)<=390*844);
});
test('zero intensity emits no new rain and clears pending budget',()=>{
 const s=new WaterScene(canvas());s.width=960;s.height=640;s._spawnBudget=.9;let impacts=0;s.impact=()=>impacts++;
 s.setRainSettings({intensity:0});for(let i=0;i<60;i++)s._spawn(1/60);assert.equal(impacts,0);assert.equal(s._spawnBudget,0);
});
test('spawn rate proportional to intensity and bounded after a stall',()=>{
 const run=intensity=>{const s=new WaterScene(canvas());s.width=960;s.height=640;s.setRainSettings({intensity});let count=0;s.impact=()=>count++;for(let i=0;i<600;i++)s._spawn(1/60);return count};
 assert.ok(Math.abs(run(2)-run(1)*2)<=2);
 const s=new WaterScene(canvas());s.width=1e5;s.height=1e5;let count=0;s.impact=()=>count++;s._spawn(10);assert.ok(count<=12);
});
test('spray budget bounded even during repeated user or rain impacts',()=>{
 const s=new WaterScene(canvas());for(let i=0;i<1000;i++)s.impact(0,0);assert.ok(s.droplets.length<=256);
});
test('wave update count is consistent across 60 and 120Hz displays',()=>{
 globalThis.requestAnimationFrame=()=>1;
 const run=hz=>{const s=new CanvasScene(canvas(),{frameRate:60});s.running=true;s._last=0;let steps=0;s.update=()=>steps++;s.draw=()=>{};for(let i=1;i<=hz*3;i++)s._tick(i*1000/hz);return steps};
 assert.ok(Math.abs(run(60)-run(120))<=1);
});
test('airborne particles return to the water and create a secondary impact',()=>{
 const s=new WaterScene(canvas());s.width=960;s.height=640;s.config.useRings=false;
 let landings=0;s.onSplashLanding=()=>landings++;
 s.impact(480,320,.8);const count=s.droplets.length;assert.ok(count>0);
 for(let i=0;i<240;i++)s._advance(1/60);
 assert.equal(s.droplets.length,0);assert.equal(landings,count);
});
test('motion falls back without WebGL and disposes its replacement canvas',async()=>{
 const { WaterGLScene }=await import('../core/water-gl-scene.js');
 const events=[];let removed=0;
 const context=new Proxy({}, {get:(_,name)=>name==='createLinearGradient'?()=>({addColorStop(){}}):()=>{}});
 const fallback={style:{},getContext:()=>context,remove:()=>removed++};
 globalThis.document={createElement:()=>({...fallback})};
 globalThis.window={devicePixelRatio:1};
 const c={...canvas(),getContext:()=>null,insertAdjacentElement(){},dataset:{},addEventListener(){},removeEventListener(){},dispatchEvent:e=>events.push(e.type)};
 const s=new WaterGLScene(c);s.resize();s.onImpact(10,20,1);s.time=1;s.draw();
 assert.equal(c.dataset.renderer,'canvas2d-fallback');assert.ok(s.fallback);
 assert.ok(events.includes('rainrendererchange'));s.dispose();assert.equal(removed,1);
});
test('water solver advances on fixed updates, including 30Hz presentation',async()=>{
 const { WaterGLScene }=await import('../core/water-gl-scene.js');
 globalThis.requestAnimationFrame=()=>1;
 const run=hz=>{
  let count=0;
  const s=Object.create(WaterGLScene.prototype);
  Object.assign(s,{running:true,_last:0,_accumulator:0,frameRate:60,time:0,width:1,height:1,_spawnBudget:0,
    rainSettings:normalizeRainSettings({intensity:0}),config:{lightning:null,gravity:260,drag:.6},
    droplets:[],rings:[],crowns:[],water:{step:()=>count++},draw:()=>{}});
  for(let i=1;i<=hz*3;i++)s._tick(i*1000/hz);return count;
 };
 assert.ok(Math.abs(run(30)-run(60))<=1);assert.ok(Math.abs(run(60)-run(120))<=1);
});
