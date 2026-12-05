/** Reproducible solver frames for the eaves motion diagnostic (no browser). */
import fs from 'node:fs';import {RippleField} from '../core/puddle3d/model.js';import {DripPattern} from '../core/puddle3d/drip-pattern.js';import {LOOKS} from '../core/puddle3d/looks.js';
const root='tests/output/puddle3d/sequence';fs.mkdirSync(root,{recursive:true});const field=new RippleField(),pattern=new DripPattern(LOOKS.eaves.drip),fps=24,frames=132,step=1/120;let t=0;
function advance(dt){for(const e of pattern.advance(dt,1))field.impact(e.x,e.z,e.strength);field.update(dt);t+=dt;}
for(let i=0;i<660;i++)advance(step);const start=t;
for(let frame=0;frame<frames;frame++){for(let i=0;i<5;i++)advance(step);fs.writeFileSync(`${root}/wave-${String(frame).padStart(4,'0')}.bin`,Buffer.from(field.floatData.buffer));}
fs.writeFileSync(root+'/manifest.json',JSON.stringify({look:'eaves',fps,frames,start,duration:frames/fps,width:field.size,height:field.size,format:'float32 RGBA normalized height/slopes',limitation:'Actual solver+shader diagnostic, omits browser UI, PMREM ground light, airborne spray and audio'},null,2)+'\n');console.log('Prepared',frames,'solver frames,',frames/fps,'seconds');
