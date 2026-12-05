/** Reproducible three-input demonstration, not a browser gesture capture. */
import fs from 'node:fs';import {RippleField} from '../core/puddle3d/model.js';import {MANUAL_DEMO} from '../core/puddle3d/manual-drops.js';import {LOOKS} from '../core/puddle3d/looks.js';
const look=LOOKS['touch-rain'],root='tests/output/puddle3d/sequence';fs.mkdirSync(root,{recursive:true});const field=new RippleField(),fps=24,frames=fps*look.motionDuration,step=1/120;let tick=0;
for(let frame=0;frame<frames;frame++){
 for(let i=0;i<5;i++){const before=tick*step,after=(tick+1)*step;for(const e of MANUAL_DEMO)if(e.time>before&&e.time<=after)field.impact(e.x,e.z,e.strength);field.update(step);tick++;}
 fs.writeFileSync(`${root}/wave-${String(frame).padStart(4,'0')}.bin`,Buffer.from(field.floatData.buffer));
}
fs.writeFileSync(root+'/manifest.json',JSON.stringify({look:look.id,fps,frames,start:0,duration:frames/fps,width:field.size,height:field.size,events:MANUAL_DEMO,format:'float32 RGBA normalized height/slopes',limitation:'Three scripted inputs through actual solver and shader; no browser gesture capture, UI, PMREM ground light or audio'},null,2)+'\n');console.log('Prepared',frames,'solver frames,',frames/fps,'seconds');
