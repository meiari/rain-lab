import {WetnessField} from '../wetness-field.js';
import {basinHeight,clamp} from './model.js';
/** Original metre-space absorption study. A persistent puddle supplies moisture
 * to a porous ground field. This is an authored diffusion model, not a soil test. */
export class CapillaryField extends WetnessField {
 constructor({size=80,worldSize=8,duration=180,initial=.5}={}){
  worldSize=clamp(Number(worldSize)||8,6,12);
  super(worldSize,worldSize,Math.round(clamp(Number(size)||80,24,128)));
  this.duration=clamp(Number(duration)||180,30,600);this.time=0;this.initial=clamp(Number(initial)||0);
  this.reservoir=new Uint8Array(this.values.length);this.permeability=new Float32Array(this.values.length);
  this.dx=worldSize/(this.cols-1);this.diffusivity=.0016;this.decay=.0006;
  for(let y=0;y<this.rows;y++)for(let x=0;x<this.cols;x++){
   const i=y*this.cols+x,px=(x/(this.cols-1)-.5)*worldSize,pz=(.5-y/(this.rows-1))*worldSize;
   this.reservoir[i]=basinHeight(px,pz)<=-.0005?1:0;
   this.permeability[i]=.85+.28*Math.sin(px*2.3+pz*.7)+.14*Math.cos(pz*3.1-px*.9);
  }
  this.reset();this.cache=new Map([[0,this.values.slice()]]);this.seek(this.initial);
 }
 reset(){for(let i=0;i<this.values.length;i++)this.values[i]=this.reservoir[i]?1:.025;this.next.set(this.values);this.time=0;}
 get stage(){return clamp(this.time/this.duration);}
 _step(dt){
  const n=this.cols,m=this.rows,rate=this.diffusivity/(this.dx*this.dx);
  for(let y=0;y<m;y++)for(let x=0;x<n;x++){
   const i=y*n+x,old=this.values[i];if(this.reservoir[i]){this.next[i]=1;continue;}
   const left=y*n+Math.max(0,x-1),right=y*n+Math.min(n-1,x+1),top=Math.max(0,y-1)*n+x,bottom=Math.min(m-1,y+1)*n+x;
   const p=this.permeability[i];
   const flux=((this.values[left]-old)*(p+this.permeability[left])+(this.values[right]-old)*(p+this.permeability[right])+(this.values[top]-old)*(p+this.permeability[top])+(this.values[bottom]-old)*(p+this.permeability[bottom]))*.5;
   this.next[i]=clamp(old+dt*(rate*flux-this.decay*old));
  }
  [this.values,this.next]=[this.next,this.values];this.time+=dt;
 }
 advance(dt){
  if(!Number.isFinite(dt)||dt<=0||this.time>=this.duration)return;
  let remaining=Math.min(dt,1,this.duration-this.time),limit=Math.min(.25,.18*this.dx*this.dx/(this.diffusivity*1.3));
  while(remaining>1e-9){const step=Math.min(limit,remaining);this._step(step);remaining-=step;}
 }
 /** Explicit comparison seek restores the deterministic no-extra-deposit study.
  * Cache 15-second checkpoints; later scrubs integrate at most one short span. */
 seek(stage){
  if(!Number.isFinite(stage))return this.stage;const target=clamp(stage)*this.duration;
  const checkpoint=Math.floor(target/15)*15;let from=0;
  for(const t of this.cache.keys())if(t<=checkpoint&&t>=from)from=t;
  this.values.set(this.cache.get(from));this.next.set(this.values);this.time=from;
  while(this.time<target-1e-8){const nextBoundary=(Math.floor((this.time+1e-7)/15)+1)*15;this.advance(Math.min(.25,target-this.time,nextBoundary-this.time));if(Math.abs(this.time-nextBoundary)<1e-6){this.time=nextBoundary;this.cache.set(nextBoundary,this.values.slice());}}
  this.time=target;return this.stage;
 }
}
