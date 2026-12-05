/** Diagnostic CPU sample only; not a browser/device GPU performance claim. */
import fs from 'node:fs';import {RippleField} from '../core/puddle3d/model.js';
const samples=[];
for(let run=0;run<3;run++){
 const f=new RippleField(),dt=1/60;let seed=14;const random=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
 for(let i=0;i<120;i++){f.impact((random()-.5)*3,(random()-.5)*1.5,.8);f.update(dt);}
 const start=performance.now();for(let i=0;i<600;i++){f.impact((random()-.5)*3,(random()-.5)*1.5,.8);f.update(dt);}samples.push((performance.now()-start)/600);
}
const out={grid:160,framesPerSample:600,samplesMsPerUpdate:samples,medianMsPerUpdate:[...samples].sort((a,b)=>a-b)[1],environment:'Cloud Node CPU only; not a real device, browser, or GPU frame-time measurement'};
if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(out,null,2));
