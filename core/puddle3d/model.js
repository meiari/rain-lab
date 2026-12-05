/** Metres, seconds. A single irregular basin, independent of camera/viewport. */
export const WORLD_SIZE = 8;
export const clamp = (n,a=0,b=1) => Math.min(b,Math.max(a,n));
export function basinDistance(x,z) {
  const a=Math.atan2(z/1.18,x/1.95);
  const radius=1+.10*Math.sin(a*3+.7)+.055*Math.sin(a*5-1.1)+.024*Math.sin(a*9+.2);
  return (Math.hypot(x/1.95,z/1.18)-radius)*1.3
    +.021*Math.sin(x*16+z*7)*Math.sin(z*13-x*6);
}
export function basinHeight(x,z) { return .038*Math.tanh(basinDistance(x,z)*2.7); }
export function shorelineWetness(height) { return 1-clamp((height+.001)/.026); }
export function worldUV(x,z) { return [x/WORLD_SIZE+.5,.5-z/WORLD_SIZE]; }
export function waveDepth(x,z,waterLevel=0) { return Math.max(0,waterLevel-basinHeight(x,z)); }
/** Stable damped wave equation. RGBA packs height and slopes for vertex/fragment
 * sampling; integer textures work without EXT_color_buffer_float. */
export class RippleField {
  constructor(size=160,worldSize=WORLD_SIZE){
    this.size=size;this.worldSize=worldSize;this.height=new Float32Array(size*size);
    this.velocity=new Float32Array(size*size);this.next=new Float32Array(size*size);
    this.depth=new Float32Array(size*size);this.damping=new Float64Array(size*size);this.bed=new Float32Array(size*size);this.waterLevel=0;this.bytes=new Uint8Array(size*size*4);this.floatData=new Float32Array(size*size*4);this.accumulator=0;
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=y*size+x;this.bed[i]=basinHeight((x/(size-1)-.5)*worldSize,(.5-y/(size-1))*worldSize);this.depth[i]=Math.max(0,-this.bed[i]);}
    this.cacheDamping();this.encode();
  }
  cacheDamping(){for(let i=0;i<this.depth.length;i++){const edge=clamp(this.depth[i]/.012);this.damping[i]=Math.exp(-(1/90)*(2.1+(1-edge)*16));}}
  setWaterLevel(level){
    if(!Number.isFinite(level))return;this.waterLevel=clamp(level,-.038,.012);
    for(let i=0;i<this.depth.length;i++){this.depth[i]=Math.max(0,this.waterLevel-this.bed[i]);if(this.depth[i]<.0005)this.height[i]=this.next[i]=this.velocity[i]=0;}
    this.cacheDamping();this.encode();
  }
  sampleHeight(x,z){
    if(!Number.isFinite(x+z))return 0;const fx=clamp(x/this.worldSize+.5)*(this.size-1),fy=clamp(.5-z/this.worldSize)*(this.size-1),x0=Math.floor(fx),y0=Math.floor(fy),x1=Math.min(this.size-1,x0+1),y1=Math.min(this.size-1,y0+1),u=fx-x0,v=fy-y0;
    return (this.height[y0*this.size+x0]*(1-u)+this.height[y0*this.size+x1]*u)*(1-v)+(this.height[y1*this.size+x0]*(1-u)+this.height[y1*this.size+x1]*u)*v;
  }
  impact(x,z,strength=1){
    const [u,v]=worldUV(x,z),cx=u*(this.size-1),cy=v*(this.size-1);
    if(!Number.isFinite(cx+cy+strength)||u<0||v<0||u>1||v>1)return;
    for(let y=Math.max(1,Math.floor(cy)-2);y<=Math.min(this.size-2,Math.ceil(cy)+2);y++)
      for(let x=Math.max(1,Math.floor(cx)-2);x<=Math.min(this.size-2,Math.ceil(cx)+2);x++){
        const i=y*this.size+x;if(this.depth[i]<.0006)continue;
        this.velocity[i]-=.038*clamp(strength,0,2)*Math.exp(-((x-cx)**2+(y-cy)**2)*1.7);
      }
  }
  update(dt){
    this.accumulator+=clamp(dt,0,.1);const step=1/90,dx=this.worldSize/(this.size-1),c=.55;
    while(this.accumulator>=step){this.accumulator-=step;
      for(let y=1;y<this.size-1;y++)for(let x=1;x<this.size-1;x++){
        const i=y*this.size+x,h=this.height[i];
        if(this.depth[i]<.0005){this.next[i]=0;this.velocity[i]=0;continue;}
        const lap=this.height[i-1]+this.height[i+1]+this.height[i-this.size]+this.height[i+this.size]-4*h;
        const damp=this.damping[i];
        this.velocity[i]=(this.velocity[i]+c*c*lap/(dx*dx)*step)*damp;
        this.next[i]=clamp(h+this.velocity[i]*step,-.006,.006)*damp;
      }
      [this.height,this.next]=[this.next,this.height];
    }
    this.encode();
  }
  encode(){const n=this.size,dx=this.worldSize/(n-1);
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const i=y*n+x,j=i*4;const sx=(this.height[y*n+Math.min(n-1,x+1)]-this.height[y*n+Math.max(0,x-1)])/(2*dx);
      const sz=(this.height[Math.max(0,y-1)*n+x]-this.height[Math.min(n-1,y+1)*n+x])/(2*dx);
      this.floatData[j]=clamp(.5+this.height[i]/.012);this.floatData[j+1]=clamp(.5+sx/.22);this.floatData[j+2]=clamp(.5+sz/.22);this.floatData[j+3]=1;
      this.bytes[j]=Math.round(this.floatData[j]*255);
      this.bytes[j+1]=Math.round(clamp(.5+sx/.22)*255);this.bytes[j+2]=Math.round(clamp(.5+sz/.22)*255);this.bytes[j+3]=255;
    }
  }
}
