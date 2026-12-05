/** Ten simulated minutes of numerical stress, not browser rendering/performance. */
import fs from 'node:fs';import assert from 'node:assert/strict';import {RippleField} from '../core/puddle3d/model.js';
const seconds=600,fps=60,f=new RippleField(),dt=1/fps,start=performance.now();let seed=801,peakHeight=0,peakVelocity=0,stopEnergy=0;
const random=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
const buffers=()=>new Set(['height','velocity','next','depth','bed','damping','bytes','floatData'].map(k=>f[k].buffer));const first=buffers();
const energy=()=>f.height.reduce((sum,h)=>sum+h*h,0);
for(let frame=0;frame<seconds*fps;frame++){
 if(frame<540*fps){for(let j=0;j<2;j++)f.impact((random()-.5)*4.5,(random()-.5)*2.7,.5+random()*1.5);if(frame%15===0)f.setWaterLevel(-.017+.016*Math.sin(frame/1800));}
 else if(frame===540*fps)stopEnergy=energy();
 f.update(dt);
 if(frame%60===0){for(const x of f.height){assert.ok(Number.isFinite(x)&&Math.abs(x)<=.006000001);peakHeight=Math.max(peakHeight,Math.abs(x));}for(const x of f.velocity){assert.ok(Number.isFinite(x));peakVelocity=Math.max(peakVelocity,Math.abs(x));}}
}
assert.ok(energy()<stopEnergy*.0001);assert.ok([...buffers()].every(b=>first.has(b)));assert.equal(buffers().size,first.size);
const result={simulatedSeconds:seconds,updates:seconds*fps,impactsPerActiveSecond:120,changingWaterLevelSeconds:540,quietTailSeconds:60,peakHeightMetres:peakHeight,peakVelocityMetresPerSecond:peakVelocity,energyAtRainStop:stopEnergy,finalEnergy:energy(),sameTypedBuffers:true,typedBufferBytes:[...first].reduce((sum,b)=>sum+b.byteLength,0),wallTimeMs:performance.now()-start,environment:'Cloud Node numerical solver only; no browser/GPU/audio test'};
fs.mkdirSync('tests/output/puddle3d',{recursive:true});fs.writeFileSync('tests/output/puddle3d/solver-soak.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
