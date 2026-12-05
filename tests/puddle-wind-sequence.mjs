/** Reproducible light rain for the twelve-second analytic wind packet. */
import fs from 'node:fs';import {RippleField,basinHeight} from '../core/puddle3d/model.js';import {LOOKS} from '../core/puddle3d/looks.js';
const look=LOOKS['passing-wind'],root='tests/output/puddle3d/sequence';fs.mkdirSync(root,{recursive:true});const field=new RippleField(),fps=24,frames=fps*look.motionDuration,step=1/120;let seed=712,credit=0;
const random=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
function advance(){credit+=step*65*look.backgroundRain;while(credit>=1){credit--;const x=(random()-.5)*5,z=(random()-.5)*3;if(basinHeight(x,z)<0)field.impact(x,z,.6+random()*.6);}field.update(step);}
for(let i=0;i<600;i++)advance();
for(let frame=0;frame<frames;frame++){for(let i=0;i<5;i++)advance();fs.writeFileSync(`${root}/wave-${String(frame).padStart(4,'0')}.bin`,Buffer.from(field.floatData.buffer));}
fs.writeFileSync(root+'/manifest.json',JSON.stringify({look:look.id,fps,frames,start:0,duration:frames/fps,width:field.size,height:field.size,format:'float32 RGBA normalized height/slopes',limitation:'Actual solver+wind/water shader diagnostic, omits browser UI, PMREM ground light, airborne spray and audio'},null,2)+'\n');console.log('Prepared',frames,'solver frames,',frames/fps,'seconds');
