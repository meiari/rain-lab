import { groundNoise } from './asphalt.js';
export const GROUND_MATERIALS = Object.freeze({
  asphalt: { label: '01 細骨材アスファルト', note: '細かな石粒・締まった濡れ縁', wetDarken: .28, absorption: .009, roughness: .22, contact: .10 },
  concrete: { label: '02 粗コンクリート', note: '気孔・吸水の広がり・柔らかい染み', wetDarken: .43, absorption: .022, roughness: .34, contact: .075 },
  pavers: { label: '03 石舗装', note: '石の面・段差・目地に残る水', wetDarken: .32, absorption: .013, roughness: .25, contact: .12 },
});
export function groundRandom(seed = 811) { let state = seed >>> 0; return () => ((state = (state * 1664525 + 1013904223) >>> 0) / 4294967296); }
export const normalizeGround = id => Object.hasOwn(GROUND_MATERIALS, id) ? id : 'asphalt';
const fract = x => x - Math.floor(x);
function hash(x, y, seed=0) {
 let n=Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(seed+37,1274126177);
 n=Math.imul(n^n>>>13,1274126177);return((n^n>>>16)>>>0)/4294967295;
}
const smooth = (a,b,x) => {const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
function cell(x,y,scale) {
 const px=x/scale,py=y/scale,ix=Math.floor(px),iy=Math.floor(py);let best=9,second=9,dx=0,dy=0,cx=0,cy=0;
 for(let yy=-1;yy<=1;yy++)for(let xx=-1;xx<=1;xx++){
  const a=ix+xx,b=iy+yy,sx=a+.18+hash(a,b,1)*.64,sy=b+.18+hash(a,b,2)*.64;
  const qx=px-sx,qy=py-sy,d=qx*qx+qy*qy;
  if(d<best){second=best;best=d;dx=qx;dy=qy;cx=a;cy=b;}else if(d<second)second=d;
 }
 return { d:Math.sqrt(best),edge:Math.sqrt(second)-Math.sqrt(best),dx,dy,id:hash(cx,cy,3) };
}
/** Top-lit, intentionally photographic-scale material study. Original procedural
 * albedo/relief, not white noise and not a full microfacet/geometry renderer. */
export function groundSample(x,y,id='asphalt') {
 const macro=groundNoise(x/150,y/150)-.5;
 const fine=groundNoise(x*1.6+11,y*1.6+53)-.5;
 if(id==='asphalt'){
  const warpX=x+(groundNoise(x/12,y/12)-.5)*7;
  const warpY=y+(groundNoise(x/17+19,y/17+7)-.5)*6;
  const c=cell(warpX,warpY,4.2),stone=smooth(.009,.08+(c.id*.04),c.edge);
  const facet=(-c.dx*.7-c.dy)*5; const tone=62+c.id*17+facet+macro*9;
  const binder=51+groundNoise(x/2.8,y/2.8)*4;
  const value=binder+(tone-binder)*stone+fine*2;
  return {rgb:[value*.97,value,value*1.035],height:.43+stone*.11+macro*.05,porosity:1-stone,roughness:.78-stone*.12};
 }
 if(id==='concrete'){
  const cloud=groundNoise(x/32+3,y/32+1)-.5;
  const pore=cell(x,y,8.7),hole=pore.id<.18?smooth(.12 + pore.id*.3,.025,pore.d)*(.3+pore.id*2):0;
  const grain=groundNoise(x/1.7,y/1.7)-.5;
  const brush=Math.sin(y*.6+groundNoise(x/50,y/60)*3)*.75;
  const trowel=(groundNoise(x/95+y/180,y/27)-.5)*16;
  const value=133+macro*21+cloud*16+grain*9+fine*2+brush+trowel-hole*31;
  return {rgb:[value*1.025,value,value*.93],height:.46+cloud*.028-hole*.07,porosity:.7+hole*.3,roughness:.92};
 }
 const row=Math.floor(y/126),shift=(row&1)*104,px=x+shift;
 const col=Math.floor(px/208),localX=fract(px/208)*208,localY=fract(y/126)*126;
 const wobble=(groundNoise(x/7,y/7)-.5)*4+(groundNoise(x/2,y/2)-.5)*1.4;
 const edge=Math.min(localX,208-localX,localY,126-localY)+wobble;
 const face=smooth(1.5,4.6,edge),n=hash(col,row,61);
 const strata=groundNoise(x/27+groundNoise(x/83,y/83)*2,y/12)-.5;
 const quartz=smooth(.76,.94,groundNoise(x/2.4+7,y/2.4+6))*11;
 const bevel=(smooth(7,3,localX)+smooth(7,3,localY)-smooth(7,3,208-localX)-smooth(7,3,126-localY))*6;
 const tone=95+n*25+strata*28+macro*13+fine*6+quartz*.45+bevel*.6;
 const mortar=45+groundNoise(x/2,y/2)*12;
 const value=mortar+(tone-mortar)*face;
 return {rgb:[value*.94,value,value*1.04],height:.31+face*(.18+n*.025)+strata*.018,porosity:1-face*.55,roughness:.83};
}
export function paintGroundMaterial(canvas,width,height,id='asphalt') {
 id=normalizeGround(id);const scale=Math.min(1,1280/Math.max(width,height));
 const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));canvas.width=w;canvas.height=h;
 const ctx=canvas.getContext('2d'),image=ctx.createImageData(w,h),heightMap=new Float32Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const sample=groundSample(x/scale,y/scale,id),i=(y*w+x)*4;
  for(let c=0;c<3;c++)image.data[i+c]=sample.rgb[c];image.data[i+3]=255;heightMap[y*w+x]=sample.height;
 }
 ctx.putImageData(image,0,0);return {heightMap,width:w,height:h,id};
}
export function sampleGroundHeight(material,u,v){
 const x=Math.min(material.width-1,Math.max(0,Math.round(u*(material.width-1))));
 const y=Math.min(material.height-1,Math.max(0,Math.round(v*(material.height-1))));
 return material.heightMap[y*material.width+x];
}
