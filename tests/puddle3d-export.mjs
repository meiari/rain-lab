/** Export actual Three geometry, patched standard-material shader and water
 * shader to the EGL diagnostic. It omits PMREM indirect illumination and UI. */
import fs from 'node:fs';import * as THREE from '../vendor/three/three.module.min.js';
import { HDRLoader } from '../vendor/three/HDRLoader.js';import { Puddle3D } from '../core/puddle3d/scene.js';
import {createFallenLeaf,fallenLeafVertex,fallenLeafFragment} from '../core/puddle3d/fallen-leaf.js';
import { PuddleLevel } from '../core/puddle3d/water-level.js';
import { CapillaryField } from '../core/puddle3d/capillary-field.js';
import { MANUAL_DEMO } from '../core/puddle3d/manual-drops.js';
import { lightCycleLighting } from '../core/puddle3d/light-cycle.js';
import { DripPattern } from '../core/puddle3d/drip-pattern.js';
import { LOOKS,normalizeLook,cameraComposition } from '../core/puddle3d/looks.js';
import { RippleField,basinHeight } from '../core/puddle3d/model.js';import {waterVertex,waterFragment} from '../core/puddle3d/shaders.js';
const preset=LOOKS[normalizeLook(process.argv[2])],level=preset.level?new PuddleLevel(preset.level):null;if(level&&process.argv[3]!==undefined)level.seek(Number(process.argv[3]));const wetting=preset.wetting?new CapillaryField(preset.wetting):null;if(wetting&&process.argv[3]!==undefined)wetting.seek(Number(process.argv[3]));const look={...preset,waterLevel:level?.value??0,stage:level?.stage??wetting?.stage??null,captureTime:preset.lightCycle?preset.lightCycle.period/2:preset.manual?1.25:preset.wind?6:4};if(preset.lightCycle)Object.assign(look,lightCycleLighting(preset,look.captureTime));const out='tests/output/puddle3d';fs.mkdirSync(out,{recursive:true});
if(wetting){fs.writeFileSync(out+'/wetness.bin',Uint8Array.from(wetting.values,v=>Math.round(v*255)));fs.writeFileSync(out+'/wetness.json',JSON.stringify({width:wetting.cols,height:wetting.rows,time:wetting.time,stage:wetting.stage}));}
const placeholder=new THREE.Texture();const host={groundId:look.ground,scene:new THREE.Scene(),shared:{},fallbackTexture:placeholder,flatNormal:placeholder};Puddle3D.prototype.createGround.call(host);
const shader={vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader,uniforms:{}};host.ground.material.onBeforeCompile(shader);
function includes(s){return s.replace(/#include <(\w+)>/g,(_,key)=>includes(THREE.ShaderChunk[key]));}
function finish(s){s=includes(s).replace(/NUM_DIR_LIGHTS/g,'1').replace(/NUM_HEMI_LIGHTS/g,'1').replace(/NUM_[A-Z_]+/g,'0').replace(/UNION_CLIPPING_PLANES/g,'0');return s.replace(/#pragma unroll_loop_start\s+for \( int i = (\d+); i < (\d+); i \+\+ \) \{([\s\S]+?)\}\s+#pragma unroll_loop_end/g,(_,a,b,body)=>Array.from({length:Number(b)-Number(a)},(_,i)=>body.replace(/\[\s*i\s*\]/g,'[ '+(i+Number(a))+' ]').replace(/UNROLLED_LOOP_INDEX/g,String(i+Number(a)))).join(''));}
const common='#version 300 es\nprecision highp float; precision highp int;\n#define texture2D texture\n#define textureCube texture\n';
const vpre=common+'#define attribute in\n#define varying out\nuniform mat4 modelMatrix,modelViewMatrix,projectionMatrix,viewMatrix;uniform mat3 normalMatrix;uniform vec3 cameraPosition;uniform bool isOrthographic;in vec3 position,normal;in vec2 uv;\n';
const fpre=common+'#define varying in\nout vec4 pc_fragColor;\n#define gl_FragColor pc_fragColor\nuniform mat4 viewMatrix;uniform vec3 cameraPosition;uniform bool isOrthographic;\n';
const tone=THREE.ShaderChunk.tonemapping_pars_fragment+'\n'+THREE.ShaderChunk.colorspace_pars_fragment+'\nvec3 toneMapping(vec3 c){return ACESFilmicToneMapping(c);}\nvec4 linearToOutputTexel(vec4 c){return sRGBTransferOETF(c);}\nfloat luminance(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}\n';
const defs=['USE_MAP','USE_NORMALMAP','USE_NORMALMAP_TANGENTSPACE','USE_ROUGHNESSMAP','USE_DISPLACEMENTMAP','OPAQUE'].map(x=>'#define '+x+'\n').join('')+['MAP_UV','NORMALMAP_UV','ROUGHNESSMAP_UV','DISPLACEMENTMAP_UV'].map(x=>'#define '+x+' uv\n').join('');
fs.writeFileSync(out+'/ground.vert',vpre+defs+finish(shader.vertexShader));
shader.fragmentShader=shader.fragmentShader.replace('#include <tonemapping_fragment>','if(uApplyTone>0.) gl_FragColor.rgb=toneMapping(gl_FragColor.rgb);').replace('#include <colorspace_fragment>','if(uApplyTone>0.) gl_FragColor=linearToOutputTexel(gl_FragColor);');
fs.writeFileSync(out+'/ground.frag',fpre+defs+tone+'uniform float uApplyTone;\n'+finish(shader.fragmentShader));
fs.writeFileSync(out+'/water.vert',vpre+finish(waterVertex));fs.writeFileSync(out+'/water.frag',fpre+'#define TONE_MAPPING\n'+tone+finish(waterFragment));
const ground=host.ground.geometry,water=new THREE.PlaneGeometry(8,8,144,144);water.rotateX(-Math.PI/2);
for(const[name,geo]of[['ground',ground],['water',water]]){for(const a of ['position','normal','uv'])fs.writeFileSync(out+'/'+name+'-'+a+'.bin',Buffer.from(geo.attributes[a].array.buffer));fs.writeFileSync(out+'/'+name+'-index.bin',Buffer.from(new Uint32Array(geo.index.array).buffer));}
const shot=cameraComposition(look.id,1.5);const camera=new THREE.PerspectiveCamera(shot.fov,1.5,.05,35);camera.position.set(...shot.position);camera.lookAt(...shot.target);camera.updateMatrixWorld();
const normal=new THREE.Matrix3().getNormalMatrix(camera.matrixWorldInverse);
const light=new THREE.Vector3(-3,6,-2).normalize().transformDirection(camera.matrixWorldInverse);const hemi=new THREE.Vector3(0,1,0).transformDirection(camera.matrixWorldInverse);
fs.writeFileSync(out+'/matrices.json',JSON.stringify({look,shot,projection:camera.projectionMatrix.elements,view:camera.matrixWorldInverse.elements,normal:normal.elements,camera:camera.position.toArray(),light:light.toArray(),hemi:hemi.toArray()}));
const wave=new RippleField();wave.setWaterLevel(look.waterLevel);let seed=144;const rand=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
let rainCredit=0;const pattern=look.pattern?new DripPattern(look.drip):null;for(let i=0;i<(look.manual?75:240);i++){if(look.manual){for(const e of MANUAL_DEMO)if(e.time>i/60&&e.time<=(i+1)/60)wave.impact(e.x,e.z,e.strength);}else if(pattern){for(const e of pattern.advance(1/60,1))wave.impact(e.x,e.z,e.strength);}else if(look.wetting||look.lightCycle){rainCredit+=65*(look.backgroundRain??1)/60;while(rainCredit>=1){rainCredit--;const x=(rand()-.5)*5,z=(rand()-.5)*3;if(basinHeight(x,z)<0)wave.impact(x,z,.6+rand()*.6);}}else if(i%2===0){const x=(rand()-.5)*5,z=(rand()-.5)*3;if(basinHeight(x,z)<0)wave.impact(x,z,.6+rand()*.6);}wave.update(1/60);}fs.writeFileSync(out+'/waves.bin',wave.bytes);fs.writeFileSync(out+'/waves-float.bin',Buffer.from(wave.floatData.buffer));
const hdrBytes=fs.readFileSync('assets/puddle3d/forest-slope.hdr');const hdr=new HDRLoader().setDataType(THREE.FloatType).parse(hdrBytes.buffer.slice(hdrBytes.byteOffset,hdrBytes.byteOffset+hdrBytes.byteLength));fs.writeFileSync(out+'/hdr.bin',Buffer.from(hdr.data.buffer));fs.writeFileSync(out+'/hdr.json',JSON.stringify({width:hdr.width,height:hdr.height}));
console.log('Exported actual patched Three standard shader, actual water shader, geometry, waves and HDR.');

if(look.leaf){
 const leaf=createFallenLeaf(look.leaf),p=look.leaf;leaf.position.set(p.x,look.waterLevel+.0008+wave.sampleHeight(p.x,p.z)*.6,p.z);leaf.rotation.y=p.angle+Math.sin(4*.15)*.016;leaf.updateMatrixWorld();
 const mv=new THREE.Matrix4().multiplyMatrices(camera.matrixWorldInverse,leaf.matrixWorld),nm=new THREE.Matrix3().getNormalMatrix(mv);
 fs.writeFileSync(out+'/leaf-matrices.json',JSON.stringify({model:leaf.matrixWorld.elements,modelView:mv.elements,normal:nm.elements}));
 for(const a of ['position','normal','uv','color'])fs.writeFileSync(out+'/leaf-'+a+'.bin',Buffer.from(leaf.geometry.attributes[a].array.buffer));fs.writeFileSync(out+'/leaf-index.bin',Buffer.from(new Uint32Array(leaf.geometry.index.array).buffer));
 fs.writeFileSync(out+'/leaf.vert',vpre+'in vec3 color;\n'+finish(fallenLeafVertex));
 const fragment=fallenLeafFragment.replace('#include <tonemapping_fragment>','if(uApplyTone>0.) gl_FragColor.rgb=toneMapping(gl_FragColor.rgb);').replace('#include <colorspace_fragment>','if(uApplyTone>0.) gl_FragColor=linearToOutputTexel(gl_FragColor);');
 fs.writeFileSync(out+'/leaf.frag',fpre+tone+'uniform float uApplyTone;\n'+finish(fragment));leaf.dispose();
}

// Optional falling-rain diagnostic: actual trajectory class, camera and Three
// exposure-ribbon shaders. Existing archived plates are never overwritten.
if(process.argv.includes('--falling')){
 const {FallingRain}=await import('../core/puddle3d/falling-rain.js');
 const {rainVertex,rainFragment}=await import('../core/puddle3d/rain-material.js');
 const {DEFAULT_RAIN,sampleRainPosition}=await import('../core/rain-settings.js');
 const probe=process.argv.includes('--rain-probe');
 const rain=new FallingRain();let credit=0;const impactWave=new RippleField();impactWave.setWaterLevel(look.waterLevel);
 const rainHost={width:720,height:480,camera};let impacts=0;
 const sequence=[];fs.mkdirSync(out+'/falling-sequence',{recursive:true});
 for(let frame=0;frame<600;frame++){
  credit+=probe?0:65*(look.backgroundRain??1)/60;
  while(credit>=1){credit--;const [sx,sy]=sampleRainPosition(DEFAULT_RAIN,720,480,rand);const p=Puddle3D.prototype.screenToGround.call(rainHost,sx,sy);if(p&&Math.abs(p.x)<3.9&&Math.abs(p.z)<3.9)rain.spawn(p.x,p.z,Math.max(look.waterLevel,basinHeight(p.x,p.z)),.8,rand());}
  if(probe&&[270,360,450].includes(frame)){
   const x=frame===270?-.45:frame===360?.4:0,z=frame===270?-.65:frame===360?.65:0;
   rain.spawn(x,z,Math.max(look.waterLevel,basinHeight(x,z)),1,.75);
  }
  rain.advance(1/60,(x,z,strength)=>{impacts++;impactWave.impact(x,z,strength);});impactWave.update(1/60);
  if(frame>=240&&(frame-240)%1===0){const n=sequence.length;sequence.push({count:rain.count,time:(frame+1)/60});fs.writeFileSync(out+'/falling-sequence/rain-'+n+'.bin',Buffer.from(rain.ribbonPositions.buffer,0,rain.count*72));fs.writeFileSync(out+'/falling-sequence/radius-'+n+'.bin',Buffer.from(rain.ribbonRadii.buffer,0,rain.count*24));fs.writeFileSync(out+'/falling-sequence/wave-'+n+'.bin',Buffer.from(impactWave.floatData.buffer));}

 }
 fs.writeFileSync(out+'/falling-sequence/manifest.json',JSON.stringify({fps:60,frames:sequence,probe}));
 fs.writeFileSync(out+'/rain-position.bin',Buffer.from(rain.ribbonPositions.buffer,0,rain.count*18*4));
 fs.writeFileSync(out+'/rain-uv.bin',Buffer.from(rain.ribbonUvs.buffer));
 fs.writeFileSync(out+'/rain-radius.bin',Buffer.from(rain.ribbonRadii.buffer));
 fs.writeFileSync(out+'/rain.json',JSON.stringify({ribbons:true,count:rain.count,impacts,exposureSeconds:[.010,.018],radius:[.0018,.0063],time:10,rate:probe?0:65*(look.backgroundRain??1)}));
 fs.writeFileSync(out+'/waves-float.bin',Buffer.from(impactWave.floatData.buffer));
 fs.writeFileSync(out+'/rain.vert',vpre+finish(rainVertex));
 fs.writeFileSync(out+'/rain.frag',fpre+'#define TONE_MAPPING\n'+tone+finish(rainFragment));
 console.log('Falling-rain state',rain.count,'active,',impacts,'completed impacts; rate',probe?0:65*(look.backgroundRain??1));
}
