/** A quiet paired drip, followed by space. Seconds/metres; frame-rate independent.
 * Visual rain intensity scales the cadence. Zero means no new impacts. */
export class DripPattern {
 constructor({x=-.65,z=.15,cycle=2.75,phases=[.64,.87]}={}){this.x=x;this.z=z;this.cycle=cycle;this.phases=phases;this.clock=0;this.index=0;}
 advance(dt,intensity=1){
  if(!Number.isFinite(dt)||dt<=0||!Number.isFinite(intensity)||intensity<=0)return [];
  this.clock+=Math.min(dt,.25)*Math.min(2,intensity);const events=[];
  for(let guard=0;guard<4;guard++){
   const cycle=Math.floor(this.index/this.phases.length),part=this.index%this.phases.length;
   const at=cycle*this.cycle+this.phases[part];if(at>this.clock+1e-9)break;
   events.push({x:this.x+(part?.024:0),z:this.z+(part?-.012:0),strength:part?.65:1.65,at});this.index++;
  }
  return events;
 }
}
export function insideRainArea(settings,x,y,width,height){
 if(settings.area!=='spot')return true;const radius=settings.radius*Math.min(width,height);
 return Math.hypot(x-settings.x*width,y-settings.y*height)<=radius;
}
