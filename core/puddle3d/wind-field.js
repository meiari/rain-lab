/** Original sub-millimetre wind-packet study; metres and seconds.
 * The JS reference and GLSL use the same closed-form height and interior slopes.
 * Not a fluid forecast: a bounded artistic packet leaves long quiet intervals. */
const clamp01=n=>Math.max(0,Math.min(1,n));
const smooth=(a,b,x)=>{const v=clamp01((x-a)/(b-a));return v*v*(3-2*v);};
export function windSurface(x,z,time,depth,spec={}){
 const amplitude=Math.max(0,Math.min(.001,Number(spec.amplitude)||0));
 const angle=Number.isFinite(spec.angle)?spec.angle:0;
 const wavelength=Math.max(.18,Math.min(1,Number(spec.wavelength)||.32));
 const period=Math.max(6,Math.min(30,Number(spec.period)||12));
 if(!Number.isFinite(x+z+time+depth)||depth<=0||amplitude===0)return [0,0,0];
 const dx=Math.cos(angle),dz=Math.sin(angle),along=x*dx+z*dz;
 const phase=((time%period)+period)%period/period,gate=smooth(0,.16,phase)*(1-smooth(.72,1,phase));
 const q=along-(-3+6*phase),envelope=Math.exp(-q*q/.36)*gate;
 const k=2*Math.PI/wavelength,carrier=k*along-time*4.1;
 const harmonic=1.43*k*along-time*5.2+.8;
 const wave=Math.sin(carrier)+.35*Math.sin(harmonic);
 const derivative=k*Math.cos(carrier)+.35*1.43*k*Math.cos(harmonic);
 const a=amplitude*smooth(.001,.009,depth)*envelope;
 const slope=a*(derivative-wave*2*q/.36);
 return [a*wave,slope*dx,slope*dz];
}
export const windGLSL=`
uniform vec4 uWind;
vec3 windSurface(vec2 p,float time,float depth){
 if(uWind.x<=0.||depth<=0.)return vec3(0.);
 vec2 direction=vec2(cos(uWind.y),sin(uWind.y));
 float along=dot(p,direction),phase=mod(time,uWind.w)/uWind.w;
 float gate=smoothstep(0.,.16,phase)*(1.-smoothstep(.72,1.,phase));
 float q=along-mix(-3.,3.,phase),envelope=exp(-q*q/.36)*gate;
 float k=6.28318530718/uWind.z,carrier=k*along-time*4.1;
 float harmonic=1.43*k*along-time*5.2+.8;
 float wave=sin(carrier)+.35*sin(harmonic);
 float derivative=k*cos(carrier)+.35*1.43*k*cos(harmonic);
 float a=uWind.x*smoothstep(.001,.009,depth)*envelope;
 float slope=a*(derivative-wave*2.*q/.36);
 return vec3(a*wave,slope*direction);
}`;
