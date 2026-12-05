import {rainVertex,rainFragment} from './rain-material.js';
import { FallingRain } from './falling-rain.js';
import * as THREE from '../../vendor/three/three.module.min.js';
import { HDRLoader } from '../../vendor/three/HDRLoader.js';
import { DEFAULT_RAIN,normalizeRainSettings,sampleRainPosition } from '../rain-settings.js';
import { GROUND_MATERIALS,normalizeGround,groundRandom } from '../ground-materials.js';
import { WetnessField } from '../wetness-field.js';
import { WORLD_SIZE,basinHeight,worldUV,RippleField,clamp } from './model.js';
import { terrainGLSL,waterVertex,waterFragment,artGLSL } from './shaders.js';
import { LOOKS,normalizeLook,cameraComposition } from './looks.js';
import { DripPattern,insideRainArea } from './drip-pattern.js';
import { PuddleLevel } from './water-level.js';
import { createFallenLeaf } from './fallen-leaf.js';
import { CapillaryField } from './capillary-field.js';
import { isManualWaterPoint } from './manual-drops.js';
import { lightCycleLighting } from './light-cycle.js';

const assets=new URL('../../assets/puddle3d/',import.meta.url);
const profiles={asphalt:{tile:3,relief:.012,normal:.65,darken:.39},concrete:{tile:2,relief:.009,normal:.55,darken:.47},pavers:{tile:2,relief:.028,normal:.65,darken:.38}};
const materialNames={...GROUND_MATERIALS,pavers:{...GROUND_MATERIALS.pavers,note:'写真計測した石舗装・沈んだ目地・濡れた接地縁'}};

/** Perspective puddle study. All meshes, depth, normal and wetness coordinates
 * share one world-space metre convention. No image-space puddle mask. */
export class Puddle3D {
 constructor(canvas){
  this.canvas=canvas;
  try{this.initialize(canvas);}catch(error){this.dispose({loseContext:false});throw error;}
 }
 initialize(canvas){
  this.canvas=canvas;this.time=0;this.lightCycleTime=0;this.running=false;this.motionPaused=false;this.disposed=false;
  this.rainSettings={...DEFAULT_RAIN};const params=new URLSearchParams(window.location.search);this.lookId=normalizeLook(params.get('look'));this.look=LOOKS[this.lookId];this.dripPattern=this.look.pattern?new DripPattern(this.look.drip):null;this.groundId=normalizeGround(params.get('ground')||this.look.ground);
  this.levelController=this.look.level?new PuddleLevel(this.look.level):null;if(this.levelController&&params.has('stage'))this.levelController.seek(Number(params.get('stage')));this.waterLevel=this.levelController?.value??0;this._levelClock=0;
  this.random=groundRandom(144);this._frame=this._frame.bind(this);this._rainCredit=0;this._wetClock=0;
  this.width=0;this.height=0;this.materialCache=new Map();this.assetErrors=[];this.onLightning=null;
  this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  this.renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));
  this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=this.look.exposure;
  this.renderer.setClearColor(0x303634);this.renderer.debug.checkShaderErrors=true;
  this.ctx=this.renderer.getContext();canvas.dataset.renderer='threejs-webgl2';
  this.scene=new THREE.Scene();this.scene.background=new THREE.Color(0x67706d);
  this.camera=new THREE.PerspectiveCamera(42,1,.05,35);this.camera.position.set(2.1,2.85,4.55);this.camera.lookAt(0,0,0);
  this.hemisphere=new THREE.HemisphereLight(new THREE.Color(...this.look.sky),new THREE.Color(...this.look.groundLight),this.look.skyPower);this.scene.add(this.hemisphere);
  this.light=new THREE.DirectionalLight(new THREE.Color(...this.look.sun),this.look.sunPower);this.light.position.set(-3,6,-2);this.scene.add(this.light);
  this.waves=new RippleField();this.waves.setWaterLevel(this.waterLevel);const preciseWaves=this.renderer.extensions.has('OES_texture_float_linear');this.waveTexture=new THREE.DataTexture(preciseWaves?this.waves.floatData:this.waves.bytes,this.waves.size,this.waves.size,THREE.RGBAFormat,preciseWaves?THREE.FloatType:THREE.UnsignedByteType);canvas.dataset.wavePrecision=preciseWaves?'float32':'byte';
  this.waveTexture.minFilter=this.waveTexture.magFilter=THREE.LinearFilter;this.waveTexture.needsUpdate=true;
  this.absorptionStudy=this.look.wetting?new CapillaryField(this.look.wetting):null;if(this.absorptionStudy&&params.has('stage'))this.absorptionStudy.seek(Number(params.get('stage')));this.wetness=this.absorptionStudy??new WetnessField(WORLD_SIZE,WORLD_SIZE,96);if(!this.absorptionStudy)this.wetness.values.fill(.12);
  this.wetBytes=new Uint8Array(this.wetness.cols*this.wetness.rows);this.wetTexture=new THREE.DataTexture(this.wetBytes,this.wetness.cols,this.wetness.rows,THREE.RedFormat);
  this.wetTexture.minFilter=this.wetTexture.magFilter=THREE.LinearFilter;
  this.target=new THREE.WebGLRenderTarget(1,1,{type:this.renderer.extensions.has('EXT_color_buffer_float')?THREE.HalfFloatType:THREE.UnsignedByteType,depthBuffer:true});
  // Refraction colour is scene-linear. Tone mapping happens only in final pass.
  this.target.texture.colorSpace=THREE.LinearSRGBColorSpace;this.target.depthTexture=new THREE.DepthTexture(1,1,THREE.UnsignedIntType);
  this.fallbackTexture=new THREE.DataTexture(new Uint8Array([128,128,128,255]),1,1,THREE.RGBAFormat);this.fallbackTexture.needsUpdate=true;
  this.flatNormal=new THREE.DataTexture(new Uint8Array([128,128,255,255]),1,1,THREE.RGBAFormat);this.flatNormal.needsUpdate=true;
  this.environmentTexture=this.fallbackTexture;
  this.shared={uWaterLevel:{value:this.waterLevel},uHeight:{value:this.fallbackTexture},uRepeat:{value:WORLD_SIZE/profiles[this.groundId].tile},uRelief:{value:profiles[this.groundId].relief},uWet:{value:this.wetTexture},uDarken:{value:profiles[this.groundId].darken}};
  this.artUniforms={uGroundContrast:{value:this.look.groundContrast??.72},uRimWetness:{value:this.look.wetting ? .12 : .94},uWind:{value:new THREE.Vector4(this.look.wind?.amplitude??0,this.look.wind?.angle??0,this.look.wind?.wavelength??.32,this.look.wind?.period??12)},uEaves:{value:this.look.pattern==='eaves'?1:0},uWaveStrength:{value:this.look.waveStrength??1},uGroundTint:{value:new THREE.Color(...this.look.groundTint)},uGroundSaturation:{value:this.look.saturation},uEnvironmentTint:{value:new THREE.Color(...this.look.environmentTint)},uEnvironmentSaturation:{value:this.look.environmentSaturation??1},uEnvironmentGain:{value:this.look.environmentGain},uEnvironmentRotation:{value:this.look.environmentRotation},uArtLightColor:{value:new THREE.Color(...this.look.lightColor)},uArtLightPosition:{value:new THREE.Vector3(...this.look.lightPosition)},uArtLightSize:{value:new THREE.Vector2(...this.look.lightSize)},uArtLightPower:{value:this.look.lightPower},uCanopy:{value:this.look.canopy},uVignette:{value:this.look.vignette}};Object.assign(this.shared,this.artUniforms);
  this.createGround();this.createWater();this._syncLeaf();this.createDroplets();this.createFallingRain();this.updateWetnessTexture();this._updateLightCycle(0);
  this._observer=new ResizeObserver(()=>this.resize());this._observer.observe(canvas);
  this._contextLost=e=>{e.preventDefault();this.stop();this.contextLost=true;canvas.dataset.renderer='threejs-context-lost';canvas.dispatchEvent(new Event('rainrendererchange'));};
  this._contextRestored=()=>{this.contextLost=false;canvas.dataset.renderer='threejs-webgl2';canvas.dispatchEvent(new Event('rainrendererchange'));this.resize();this.draw();if(!this.motionPaused&&!document.hidden)this.start();};
  canvas.addEventListener('webglcontextlost',this._contextLost);canvas.addEventListener('webglcontextrestored',this._contextRestored);
  this.bindCamera();this.resize();this.ready=Promise.all([this.loadGround(this.groundId),this.loadEnvironment()]).then(()=>{if(!this.disposed){this.draw();canvas.dataset.assets=this.assetErrors.length?'partial':'ready';canvas.dispatchEvent(new Event('rainrendererchange'));}});
 }
 createGround(){
  const geometry=new THREE.PlaneGeometry(WORLD_SIZE,WORLD_SIZE,240,240);geometry.rotateX(-Math.PI/2);
  const p=geometry.attributes.position,uv=geometry.attributes.uv;
  // Dense, centimetre-scale mesh at the waterline, sparse overscan out to 43 m.
  // This prevents the photographed road from ending at the edge of a square.
  const extend=v=>Math.sign(v)*(Math.abs(v)<=3?Math.abs(v):3+Math.pow(Math.abs(v)-3,3)*40);
  for(let i=0;i<p.count;i++){const x=extend(p.getX(i)),z=extend(p.getZ(i));p.setXYZ(i,x,basinHeight(x,z),z);uv.setXY(i,x/WORLD_SIZE+.5,.5-z/WORLD_SIZE);}geometry.computeVertexNormals();
  const material=new THREE.MeshStandardMaterial({color:0xa9aaa2,roughness:.92,metalness:0,map:this.fallbackTexture,normalMap:this.flatNormal,roughnessMap:this.fallbackTexture,displacementMap:this.fallbackTexture,displacementScale:profiles[this.groundId].relief,displacementBias:-profiles[this.groundId].relief/2,envMapIntensity:.75});
  material.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,this.shared);shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vGroundWorld;');
   shader.vertexShader=shader.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvGroundWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
   shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>\nvarying vec3 vGroundWorld;uniform sampler2D uWet;uniform float uDarken;${artGLSL}`);
   shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    vec2 wetUv=vec2(vGroundWorld.x,-vGroundWorld.z)/8.+.5;
    float rim=1.-smoothstep(uWaterLevel-.001,uWaterLevel+.028,vGroundWorld.y);
    float wet=max(texture2D(uWet,wetUv).r,rim*uRimWetness);
    diffuseColor.rgb*=1.-wet*uDarken;
    float gray=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
    diffuseColor.rgb=mix(vec3(gray),diffuseColor.rgb,uGroundSaturation);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13)+(diffuseColor.rgb-vec3(.13))*uGroundContrast,1.-uGroundSaturation)*uGroundTint;
    diffuseColor.rgb*=artGroundShade(vGroundWorld.xz);`);
   shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>\nroughnessFactor=mix(max(.64,roughnessFactor),.20,wet*wet);roughnessFactor=mix(roughnessFactor,max(.56,roughnessFactor),1.-uGroundSaturation);`);
  };
  this.ground=new THREE.Mesh(geometry,material);this.scene.add(this.ground);
 }
 createWater(){
  const geometry=new THREE.PlaneGeometry(WORLD_SIZE,WORLD_SIZE,144,144);geometry.rotateX(-Math.PI/2);
  this.waterUniforms={...this.shared,uWave:{value:this.waveTexture},uGround:{value:this.target.texture},uDepth:{value:this.target.depthTexture},uEnvironment:{value:this.fallbackTexture},uEnvironmentReady:{value:0},uResolution:{value:new THREE.Vector2(1,1)},uNear:{value:this.camera.near},uFar:{value:this.camera.far},uTime:{value:0}};
  this.water=new THREE.Mesh(geometry,new THREE.ShaderMaterial({uniforms:this.waterUniforms,vertexShader:waterVertex,fragmentShader:waterFragment}));
  this.water.position.y=this.waterLevel+.0005;this.water.renderOrder=2;this.scene.add(this.water);
 }
 _syncLeaf(){
  const p=this.look.leaf;if(!p){this.leafMesh?.dispose();this.leafMesh=null;return;}
  const key=`${p.seed}/${p.length}`;if(this.leafMesh&&this.leafKey!==key){this.leafMesh.dispose();this.leafMesh=null;}this.leafKey=key;
  if(!this.leafMesh){this.leafMesh=createFallenLeaf({seed:p.seed,length:p.length});this.leafMesh.renderOrder=3;this.scene.add(this.leafMesh);}
  const u=this.leafMesh.material.uniforms;u.uLeafSkyColor.value.setRGB(...this.look.sky);u.uLeafGroundColor.value.setRGB(...this.look.groundLight);u.uLeafSunColor.value.setRGB(...this.look.sun);u.uLeafSkyPower.value=this.look.skyPower;u.uLeafSunPower.value=this.look.sunPower;
  this._updateLeaf();
 }
 _updateLeaf(){if(!this.leafMesh)return;const p=this.look.leaf;this.leafMesh.position.set(p.x,this.waterLevel+.0008+this.waves.sampleHeight(p.x,p.z)*.6,p.z);this.leafMesh.rotation.y=p.angle+Math.sin(this.time*.15)*.016;}
 createDroplets(){
  this.drops=[];this.dropGeometry=new THREE.SphereGeometry(1,5,4);
  this.dropMaterial=new THREE.MeshPhysicalMaterial({color:0xbdd0d1,metalness:0,roughness:.1,transparent:true,opacity:.6,envMapIntensity:1.3});
  this.spray=new THREE.InstancedMesh(this.dropGeometry,this.dropMaterial,160);this.spray.count=0;this.spray.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.spray.frustumCulled=false;
  this.dropDummy=new THREE.Object3D();this.scene.add(this.spray);
 }
 createFallingRain(){
  this.fallingRain=new FallingRain();this.rainRandom=groundRandom(8144);
  this.rainGeometry=new THREE.BufferGeometry();
  this.rainPosition=new THREE.BufferAttribute(this.fallingRain.ribbonPositions,3);this.rainPosition.setUsage(THREE.DynamicDrawUsage);
  this.rainGeometry.setAttribute('position',this.rainPosition);
  this.rainGeometry.setAttribute('rainUv',new THREE.BufferAttribute(this.fallingRain.ribbonUvs,2));
  this.rainRadius=new THREE.BufferAttribute(this.fallingRain.ribbonRadii,1);this.rainRadius.setUsage(THREE.DynamicDrawUsage);this.rainGeometry.setAttribute('rainRadius',this.rainRadius);this.rainGeometry.setDrawRange(0,0);
  this.rainMaterial=new THREE.ShaderMaterial({vertexShader:rainVertex,fragmentShader:rainFragment,uniforms:{uRainResolution:{value:new THREE.Vector2(720,480)},uRainSky:{value:new THREE.Color(.8,.85,.89)},uRainLight:{value:1}},transparent:true,depthWrite:false,depthTest:true,side:THREE.DoubleSide});
  this.rainLines=new THREE.Mesh(this.rainGeometry,this.rainMaterial);this.rainLines.frustumCulled=false;this.rainLines.renderOrder=4;this.scene.add(this.rainLines);
 }
 queueFallingDrop(x,z,strength){
  if(Math.abs(x)>3.9||Math.abs(z)>3.9)return;
  this.fallingRain.spawn(x,z,Math.max(this.waterLevel,basinHeight(x,z)),strength,this.rainRandom());
 }
 async loadGround(id){
  if(!this.materialCache.has(id)){
   const loader=new THREE.TextureLoader();
   const pending=Promise.allSettled(['color','normal','rough','height'].map(async key=>{
    const texture=await loader.loadAsync(new URL(`${id}-${key}.webp`,assets).href);
    texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.setScalar(WORLD_SIZE/profiles[id].tile);texture.anisotropy=Math.min(8,this.renderer.capabilities.getMaxAnisotropy());
    if(key==='color')texture.colorSpace=THREE.SRGBColorSpace;return texture;
   })).then(results=>{
    const textures=results.filter(r=>r.status==='fulfilled').map(r=>r.value),failed=results.find(r=>r.status==='rejected');
    if(failed){textures.forEach(t=>t.dispose());if(this.materialCache.get(id)===pending)this.materialCache.delete(id);this.assetErrors=this.assetErrors.filter(e=>!e.startsWith(id+':'));this.assetErrors.push(`${id}: ${failed.reason?.message||'texture load failed'}`);if(!this.disposed)this.canvas.dispatchEvent(new Event('rainrendererchange'));return null;}
    return {textures,disposed:false};
   });
   this.materialCache.set(id,pending);
  }
  const result=await this.materialCache.get(id);if(!result)return;
  if(this.disposed){disposeGroundSet(result);return;}
  this.assetErrors=this.assetErrors.filter(e=>!e.startsWith(id+':'));
  if(id!==this.groundId){this.canvas.dispatchEvent(new Event('rainrendererchange'));return;}
  const [color,normal,rough,height]=result.textures,p=profiles[id],m=this.ground.material;
  m.color.set(0xffffff);m.map=color;m.normalMap=normal;m.roughnessMap=rough;m.normalScale.setScalar(p.normal*(this.lookId==='study'?1:(this.look?.normalScale??.36)));m.displacementMap=height;m.displacementScale=p.relief;m.displacementBias=-p.relief/2;m.needsUpdate=true;
  this.shared.uHeight.value=height;this.shared.uRepeat.value=WORLD_SIZE/p.tile;this.shared.uRelief.value=p.relief;this.shared.uDarken.value=p.darken;
  this.wetness.absorption=GROUND_MATERIALS[id].absorption;this.loadedGroundId=id;this.assetErrors=this.assetErrors.filter(e=>!e.startsWith(id+':'));this.canvas.dispatchEvent(new Event('rainrendererchange'));this.draw();
 }
 async loadEnvironment(){
  try{
   const hdr=await new HDRLoader().loadAsync(new URL('forest-slope.hdr',assets).href);
   if(this.disposed){hdr.dispose();return;}
   hdr.mapping=THREE.EquirectangularReflectionMapping;this.environmentTexture=hdr;
   this.pmrem=new THREE.PMREMGenerator(this.renderer);this.envTarget=this.pmrem.fromEquirectangular(hdr);this.pmrem.dispose();this.pmrem=null;
   this.scene.environment=this.envTarget.texture;this.scene.environmentIntensity=this.lightCycleState?.environmentStrength??this.look.environmentStrength;
   this.waterUniforms.uEnvironment.value=hdr;this.waterUniforms.uEnvironmentReady.value=1;
  }catch(error){this.pmrem?.dispose();this.pmrem=null;this.assetErrors.push(`HDR: ${error.message||'load failed'}`);}
 }
 bindCamera(){
  // The user's reference was downward-looking. Framing is authored and locked:
  // canvas taps restore UI; they must never orbit, tilt or zoom the composition.
  this._updateCamera=()=>{const shot=cameraComposition(this.lookId,this.camera.aspect);this.camera.fov=shot.fov;this.camera.position.set(...shot.position);this.camera.lookAt(...shot.target);};
 }
 setLook(id){
  this.fallingRain?.clear();this.rainGeometry?.setDrawRange(0,0);this._rainCredit=0;this.lookId=normalizeLook(id);this.look=LOOKS[this.lookId];const p=this.look;this.levelController=p.level?new PuddleLevel(p.level):null;this._syncAbsorption();this._syncWaterLevel(true);this.dripPattern=p.pattern?new DripPattern(p.drip):null;this.artUniforms.uWaveStrength.value=p.waveStrength??1;this.artUniforms.uWind.value.set(p.wind?.amplitude??0,p.wind?.angle??0,p.wind?.wavelength??.32,p.wind?.period??12);this.artUniforms.uEaves.value=p.pattern==='eaves'?1:0;
  this.artUniforms.uGroundContrast.value=p.groundContrast??.72;this.artUniforms.uRimWetness.value=p.wetting ? .12 : .94;this.artUniforms.uGroundTint.value.setRGB(...p.groundTint);this.artUniforms.uGroundSaturation.value=p.saturation;
  this.artUniforms.uEnvironmentTint.value.setRGB(...p.environmentTint);this.artUniforms.uEnvironmentSaturation.value=p.environmentSaturation??1;this.artUniforms.uEnvironmentGain.value=p.environmentGain;this.artUniforms.uEnvironmentRotation.value=p.environmentRotation;
  this.artUniforms.uArtLightColor.value.setRGB(...p.lightColor);this.artUniforms.uArtLightPosition.value.set(...p.lightPosition);this.artUniforms.uArtLightSize.value.set(...p.lightSize);this.artUniforms.uArtLightPower.value=p.lightPower;this.artUniforms.uCanopy.value=p.canopy;this.artUniforms.uVignette.value=p.vignette;
  this.hemisphere.color.setRGB(...p.sky);this.hemisphere.groundColor.setRGB(...p.groundLight);this.hemisphere.intensity=p.skyPower;this.light.color.setRGB(...p.sun);this.light.intensity=p.sunPower;
  this.renderer.toneMappingExposure=p.exposure;this.scene.environmentIntensity=p.environmentStrength;this.lightCycleTime=0;this._updateLightCycle(0);
  this.setGroundMaterial(p.ground);this.ground.material.normalScale.setScalar(profiles[p.ground].normal*(this.lookId==='study'?1:(this.look?.normalScale??.36)));this._syncLeaf();this.resize();return this.lookId;
 }
 _updateLightCycle(dt=0){
  if(!this.look.lightCycle){this.lightCycleState=null;return;}
  this.lightCycleTime=(this.lightCycleTime??0)+Math.max(0,Number.isFinite(dt)?dt:0);const s=lightCycleLighting(this.look,this.lightCycleTime);this.lightCycleState=s;
  this.hemisphere.color.setRGB(...s.sky);this.hemisphere.intensity=s.skyPower;this.light.intensity=s.sunPower;
  this.artUniforms.uEnvironmentTint.value.setRGB(...s.environmentTint);this.artUniforms.uEnvironmentGain.value=s.environmentGain;this.scene.environmentIntensity=s.environmentStrength;
 }
 _syncAbsorption(){
  if(!this.look.wetting&&!this.absorptionStudy)return;
  this.absorptionStudy=this.look.wetting?new CapillaryField(this.look.wetting):null;
  this.wetness=this.absorptionStudy??new WetnessField(WORLD_SIZE,WORLD_SIZE,96);if(!this.absorptionStudy)this.wetness.values.fill(.12);
  this.wetBytes=new Uint8Array(this.wetness.values.length);this.wetTexture.image={data:this.wetBytes,width:this.wetness.cols,height:this.wetness.rows};this.updateWetnessTexture();
 }
 getAbsorptionStage(){return this.absorptionStudy?.stage??null;}
 setAbsorptionStage(stage){if(!this.absorptionStudy)return null;this.absorptionStudy.seek(stage);this.updateWetnessTexture();this.draw();return this.absorptionStudy.stage;}
 getWaterStage(){return this.levelController?.stage??null;}
 setWaterStage(stage){if(!this.levelController)return null;this.levelController.seek(stage);this._syncWaterLevel(true);this.draw();return this.levelController.stage;}
 _syncWaterLevel(force=false){
  this.waterLevel=this.levelController?.value??0;this.shared.uWaterLevel.value=this.waterLevel;this.water.position.y=this.waterLevel+.0005;
  if(force||this._levelClock>=.25){this._levelClock=0;this.waves.setWaterLevel(this.waterLevel);this.waveTexture.needsUpdate=true;this.canvas.dispatchEvent(new Event('rainwaterstagechange'));}
 }
 getRendererStatus(){return this.contextLost?'描画が一時停止しています · GPUの復帰を待っています':this.assetErrors.length?'3D描画 · 一部の素材を読み込めませんでした':'Three.js 3D · 見下ろす構図を固定 · 音量はDEBUG';}
 getGroundMaterials(){return materialNames;}
 setGroundMaterial(id){const next=normalizeGround(id);if(next!==this.groundId||this.loadedGroundId!==next||!this.materialCache.has(next)){this.groundId=next;this.ready=this.loadGround(next);this.canvas.dispatchEvent(new Event('raingroundchange'));}return next;}
 setRainSettings(patch){const previous=this.rainSettings;this.rainSettings=normalizeRainSettings(patch,this.rainSettings);if(this.rainSettings.intensity===0||['area','x','y','radius'].some(key=>previous[key]!==this.rainSettings[key])){this._rainCredit=0;this.fallingRain?.clear();this.rainGeometry?.setDrawRange(0,0);}return this.rainSettings;}
 resize(){if(this.disposed)return;const r=this.canvas.getBoundingClientRect();this.width=Math.max(1,Math.round(r.width));this.height=Math.max(1,Math.round(r.height));this.renderer.setSize(this.width,this.height,false);this.camera.aspect=this.width/this.height;
  // Portrait framing retains the whole puddle, rather than chopping off its shore.
  this._updateCamera();
  this.camera.updateProjectionMatrix();
  const size=this.renderer.getDrawingBufferSize(new THREE.Vector2());this.target.setSize(size.x,size.y);this.waterUniforms.uResolution.value.copy(size);this.draw();
 }
 start(){if(this.running||this.disposed||this.contextLost||document.hidden)return;this.resize();this.running=true;this._last=performance.now();this._raf=requestAnimationFrame(this._frame);}
 stop(){this.running=false;if(this._raf)cancelAnimationFrame(this._raf);this._raf=null;}
 _frame(now){if(!this.running)return;const dt=Math.min(.05,(now-this._last)/1000);this._last=now;this.update(dt);this.draw();this._raf=requestAnimationFrame(this._frame);}
 screenToGround(x,y){const p=new THREE.Vector3(x/this.width*2-1,1-y/this.height*2,.5).unproject(this.camera);const ray=p.sub(this.camera.position).normalize();if(ray.y>=-.001)return null;const t=-this.camera.position.y/ray.y;return this.camera.position.clone().addScaledVector(ray,t);}
 manualDropAtScreen(x,y){if(!Number.isFinite(x+y)||x<0||y<0||x>this.width||y>this.height)return false;const p=this.screenToGround(x,y);return this.placeManualDrop(p);}
 placeManualDrop(point={x:0,z:0},now=performance.now()){
  if(!this.look?.manual||this.disposed||this.contextLost||!Number.isFinite(now)||now-(this._lastManualDropAt??-Infinity)<180||!isManualWaterPoint(point,this.waterLevel))return false;
  this._lastManualDropAt=now;this.waves.impact(point.x,point.z,1.8);
  // Reduced-motion/explicit pause gets one settled snapshot, never a new RAF.
  if(this.motionPaused||!this.running){for(let i=0;i<12;i++)this.waves.update(1/60);this.waveTexture.needsUpdate=true;this.draw();}
  return true;
 }
 impact(x,z,strength=1){
  if(Math.abs(x)>3.9||Math.abs(z)>3.9)return;const [u,v]=worldUV(x,z);if(!this.absorptionStudy)this.wetness.deposit(u*WORLD_SIZE,v*WORLD_SIZE,.028*GROUND_MATERIALS[this.groundId].absorption/.013);
  const water=basinHeight(x,z)<this.waterLevel;if(water)this.waves.impact(x,z,strength);
  const count=water?2:1;for(let i=0;i<count&&this.drops.length<160;i++){const a=this.random()*Math.PI*2;this.drops.push({x,z,y:Math.max(this.waterLevel+.002,basinHeight(x,z)),vx:Math.cos(a)*.12,vz:Math.sin(a)*.12,vy:.35+this.random()*.45,age:0,size:.0025+this.random()*.0019,water});}
 }
 update(dt){
  this.time+=dt;this.waterUniforms.uTime.value=this.time;this._updateLightCycle(dt);
  if(this.levelController){this.levelController.advance(dt,this.rainSettings.intensity);this._levelClock+=dt;this._syncWaterLevel();}
  const area=this.rainSettings.area==='spot'?Math.min(1,Math.PI*(this.rainSettings.radius*Math.min(this.width,this.height))**2/(this.width*this.height)):1;
  this._rainCredit+=dt*65*this.rainSettings.intensity*area*(this.look.backgroundRain??1);
  while(this._rainCredit>=1){this._rainCredit--;const [x,y]=sampleRainPosition(this.rainSettings,this.width,this.height,this.random),p=this.screenToGround(x,y);if(p&&(!this.dripPattern||p.z>-.55+p.x*.12))this.queueFallingDrop(p.x,p.z,.6+this.random()*.6);}
  if(this.dripPattern)for(const event of this.dripPattern.advance(dt,this.rainSettings.intensity)){
   const screen=new THREE.Vector3(event.x,0,event.z).project(this.camera),x=(screen.x*.5+.5)*this.width,y=(.5-screen.y*.5)*this.height;
   if(insideRainArea(this.rainSettings,x,y,this.width,this.height))this.queueFallingDrop(event.x,event.z,event.strength);
  }
  this.fallingRain.advance(dt,(x,z,strength)=>this.impact(x,z,strength));this.rainGeometry.setDrawRange(0,this.fallingRain.count*6);this.rainPosition.needsUpdate=true;this.rainRadius.needsUpdate=true;
  this.waves.update(dt);this.waveTexture.needsUpdate=true;this._updateLeaf();
  // Actual projected impacts drive localized moisture; background evaporation is
  // spatially neutral, so a screen-space spotlight cannot wet an unrelated patch.
  this.wetness.advance(dt,{...this.rainSettings,intensity:0});this._wetClock+=dt;if(this._wetClock>.12){this._wetClock=0;this.updateWetnessTexture();if(this.absorptionStudy)this.canvas.dispatchEvent(new Event('rainabsorptionstagechange'));}
  for(let i=this.drops.length-1;i>=0;i--){const d=this.drops[i];d.age+=dt;d.vy-=9.81*dt;d.x+=d.vx*dt;d.z+=d.vz*dt;d.y+=d.vy*dt;
   if(d.y<Math.max(this.waterLevel,basinHeight(d.x,d.z))||d.age>.4){if(d.water)this.waves.impact(d.x,d.z,.15);this.drops.splice(i,1);}}
  this.spray.count=this.drops.length;for(let i=0;i<this.drops.length;i++){const d=this.drops[i];this.dropDummy.position.set(d.x,d.y,d.z);this.dropDummy.scale.set(d.size,d.size*1.4,d.size);this.dropDummy.updateMatrix();this.spray.setMatrixAt(i,this.dropDummy.matrix);}this.spray.instanceMatrix.needsUpdate=true;
 }
 updateWetnessTexture(){for(let i=0;i<this.wetBytes.length;i++)this.wetBytes[i]=Math.round(this.wetness.values[i]*255);this.wetTexture.needsUpdate=true;}
 draw(){if(this.disposed||this.contextLost)return;
  const rainLight=this.lightCycleState??this.look;
  this.renderer.getDrawingBufferSize(this.rainMaterial.uniforms.uRainResolution.value);
  this.rainMaterial.uniforms.uRainSky.value.setRGB(...rainLight.sky);
  this.rainMaterial.uniforms.uRainLight.value=rainLight.skyPower;
  const tone=this.renderer.toneMapping;this.water.visible=false;this.spray.visible=false;this.rainLines.visible=false;this.renderer.toneMapping=THREE.NoToneMapping;this.renderer.setRenderTarget(this.target);this.renderer.render(this.scene,this.camera);
  this.renderer.setRenderTarget(null);this.renderer.toneMapping=tone;this.water.visible=true;this.spray.visible=true;this.rainLines.visible=true;this.renderer.render(this.scene,this.camera);
 }
 dispose({loseContext=true}={}){if(this.disposed)return;this.disposed=true;this.stop();this._observer?.disconnect();this.canvas.removeEventListener('webglcontextlost',this._contextLost);this.canvas.removeEventListener('webglcontextrestored',this._contextRestored);
  this.ground?.geometry.dispose();this.ground?.material.dispose();this.water?.geometry.dispose();this.water?.material.dispose();this.rainGeometry?.dispose();this.rainMaterial?.dispose();this.fallingRain?.clear();this.dropGeometry?.dispose();this.dropMaterial?.dispose();this.spray?.dispose();this.leafMesh?.dispose();
  this.waveTexture?.dispose();this.wetTexture?.dispose();this.target?.dispose();this.fallbackTexture?.dispose();this.flatNormal?.dispose();this.envTarget?.dispose();this.pmrem?.dispose();if(this.environmentTexture&&this.environmentTexture!==this.fallbackTexture)this.environmentTexture.dispose();
  for(const pending of this.materialCache?.values()??[])pending.then(disposeGroundSet);this.renderer?.dispose();if(loseContext)this.renderer?.forceContextLoss();
 }
}
function disposeGroundSet(result){if(!result||result.disposed)return;result.disposed=true;result.textures.forEach(t=>t.dispose());}
