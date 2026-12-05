/** Bounded world-space rain trajectories. A drop hits exactly once at its foot.
 * The fixed typed buffers are shared directly with the renderer. */
export class FallingRain {
 constructor(capacity=256){
  this.capacity=capacity;this.count=0;
  this.landed=new Uint8Array(capacity);
  this.state=new Float32Array(capacity*6); // x,z,y,floor,speed,strength
  this.positions=new Float32Array(capacity*6); // trajectory head and exposure tail
  this.ribbonPositions=new Float32Array(capacity*18);
  this.ribbonUvs=new Float32Array(capacity*12);
  this.ribbonRadii=new Float32Array(capacity*6);
  for(let n=0;n<capacity;n++)this.ribbonUvs.set([-1,0,1,0,-1,1,-1,1,1,0,1,1],n*12);
 }
 spawn(x,z,floor,strength=1,variation=.5){
  if(this.count>=this.capacity||![x,z,floor,strength,variation].every(Number.isFinite))return false;
  const i=this.count++*6,v=Math.min(1,Math.max(0,variation));
  this.landed[this.count-1]=0;
  this.state.set([x,z,floor+1.5+.6*v,floor,3.8+4.2*v,Math.max(0,strength)],i);
  this.write(this.count-1);return true;
 }
 write(n){
  const i=n*6,s=this.state,y=s[i+2],v=(s[i+4]-3.8)/4.2;
  // 1/55–1/100 s exposure, not a fixed geometric stick. Larger drops fall
  // faster. Exposure varies slightly to represent a soft optical footprint.
  const length=s[i+4]*(.010+.008*v),tail=y+length;
  this.positions.set([s[i],Math.max(y,s[i+3]),s[i+1],s[i],tail,s[i+1]],i);
  // Gaussian support radius includes the soft optical halo, not drop diameter.
  const radius=.0018+.0045*v*v;
  for(let k=0;k<6;k++){
   const t=this.ribbonUvs[n*12+k*2+1];
   this.ribbonPositions.set([s[i],t?tail:Math.max(y,s[i+3]),s[i+1]],n*18+k*3);
   this.ribbonRadii[n*6+k]=radius;
  }
 }
 advance(dt,impact){
  if(!Number.isFinite(dt)||dt<=0)return;
  for(let n=this.count-1;n>=0;n--){const i=n*6,s=this.state;s[i+2]-=s[i+4]*dt;
   if(s[i+2]<=s[i+3]&&!this.landed[n]){impact(s[i],s[i+1],s[i+5]);this.landed[n]=1;}
   const v=(s[i+4]-3.8)/4.2,exposureLength=s[i+4]*(.010+.008*v);
   if(s[i+2]+exposureLength<=s[i+3]){this.count--;if(n!==this.count){s.copyWithin(i,this.count*6,this.count*6+6);this.landed[n]=this.landed[this.count];}}
  }
  for(let n=0;n<this.count;n++)this.write(n);
 }
 clear(){this.count=0;}
}
