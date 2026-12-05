/** Shared runtime lighting state + actual solver, exported for the EGL renderer. */
import fs from 'node:fs';import {RippleField,basinHeight} from '../core/puddle3d/model.js';import {lightCycleLighting} from '../core/puddle3d/light-cycle.js';import {LOOKS} from '../core/puddle3d/looks.js';
const look=LOOKS['rain-break'],root='tests/output/puddle3d/sequence';fs.mkdirSync(root,{recursive:true});const field=new RippleField(),fps=24,frames=fps*look.motionDuration,step=1/120,lighting=[];let tick=0,credit=0,seed=1010;
const random=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
for(let frame=0;frame<frames;frame++){
 for(let i=0;i<5;i++){credit+=step*65*look.backgroundRain;while(credit>=1){credit--;const x=(random()-.5)*5,z=(random()-.5)*3;if(basinHeight(x,z)<0)field.impact(x,z,.6+random()*.6);}field.update(step);tick++;}
 fs.writeFileSync(`${root}/wave-${String(frame).padStart(4,'0')}.bin`,Buffer.from(field.floatData.buffer));lighting.push(lightCycleLighting(look,tick*step));
}
fs.writeFileSync(root+'/manifest.json',JSON.stringify({look:look.id,fps,frames,start:0,duration:frames/fps,width:field.size,height:field.size,lighting,format:'float32 RGBA normalized height/slopes plus runtime lighting state',limitation:'Actual solver+shader+lighting diagnostic; no browser GPU capture, PMREM ground light or audio'},null,2)+'\n');console.log('Prepared',frames,'wave and lighting frames,',frames/fps,'seconds');
