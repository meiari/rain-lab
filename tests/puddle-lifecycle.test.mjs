import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
import * as THREE from '../vendor/three/three.module.min.js';import {Puddle3D} from '../core/puddle3d/scene.js';
function fixture(id='pavers'){
 const s=Object.assign(Object.create(Puddle3D.prototype),{canvas:new EventTarget(),groundId:id,lookId:'blue-hour',materialCache:new Map(),assetErrors:[],disposed:false,running:false,renderer:{capabilities:{getMaxAnisotropy:()=>8},dispose(){},forceContextLoss(){}},ground:{geometry:{dispose(){}},material:new THREE.MeshStandardMaterial()},wetness:{},shared:Object.fromEntries(['uHeight','uRepeat','uRelief','uDarken'].map(k=>[k,{value:null}])),draws:0,draw(){this.draws++;}});return s;
}
function tex(){const t=new THREE.Texture();t.disposals=0;t.addEventListener('dispose',()=>t.disposals++);return t;}
test('transient material failure disposes partial textures and retries the same selection',async()=>{
 const original=THREE.TextureLoader.prototype.loadAsync,s=fixture(),made=[];let calls=0,status=0;s.canvas.addEventListener('rainrendererchange',()=>status++);
 THREE.TextureLoader.prototype.loadAsync=async()=>{calls++;if(calls===2)throw Error('temporary');const t=tex();made.push(t);return t;};
 try{await s.loadGround('pavers');assert.equal(calls,4);assert.equal(s.materialCache.has('pavers'),false);assert.equal(s.assetErrors.length,1);assert.ok(made.every(t=>t.disposals===1));s.setGroundMaterial('pavers');await s.ready;assert.equal(calls,8);assert.equal(s.loadedGroundId,'pavers');assert.equal(s.assetErrors.length,0);assert.ok(status>=2);}finally{THREE.TextureLoader.prototype.loadAsync=original;s.dispose();await new Promise(setImmediate);}
});
test('late texture completions after disposal are disposed once',async()=>{
 const original=THREE.TextureLoader.prototype.loadAsync,s=fixture(),resolve=[],made=[];
 THREE.TextureLoader.prototype.loadAsync=()=>new Promise(r=>resolve.push(r));
 try{const p=s.loadGround('pavers');s.dispose();for(const r of resolve){const t=tex();made.push(t);r(t);}await p;await new Promise(setImmediate);assert.equal(s.draws,0);assert.ok(made.every(t=>t.disposals===1));}finally{THREE.TextureLoader.prototype.loadAsync=original;}
});
test('partial initialization cleanup is safe and does not kill the fallback context',()=>{
 let renderer=0,context=0,target=0;const s=Object.assign(Object.create(Puddle3D.prototype),{canvas:new EventTarget(),disposed:false,renderer:{dispose(){renderer++;},forceContextLoss(){context++;}},target:{dispose(){target++;}}});s.dispose({loseContext:false});s.dispose();assert.deepEqual([renderer,context,target],[1,0,1]);
});
test('hidden documents cannot restart rendering',()=>{const previous=globalThis.document;globalThis.document={hidden:true};try{let resized=0;const s={running:false,disposed:false,contextLost:false,resize(){resized++;}};Puddle3D.prototype.start.call(s);assert.equal(resized,0);assert.equal(s.running,false);}finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}});
test('same-ground study to art preset updates normal scale immediately',()=>{
 const s=fixture('asphalt');s.loadedGroundId='asphalt';s.materialCache.set('asphalt',Promise.resolve(null));s.lookId='study';s._syncWaterLevel=()=>{};s.ground.material.normalScale.setScalar(.65);s.scene={};s.resize=()=>{};s.hemisphere={color:new THREE.Color(),groundColor:new THREE.Color()};s.light={color:new THREE.Color()};
 s.artUniforms={uWind:{value:new THREE.Vector4()}};for(const k of ['uGroundTint','uEnvironmentTint','uArtLightColor'])s.artUniforms[k]={value:new THREE.Color()};for(const k of ['uArtLightPosition','uArtLightSize'])s.artUniforms[k]={value:new THREE.Vector3()};for(const k of ['uGroundContrast','uRimWetness','uEaves','uWaveStrength','uGroundSaturation','uEnvironmentSaturation','uEnvironmentGain','uEnvironmentRotation','uArtLightPower','uCanopy','uVignette'])s.artUniforms[k]={value:0};
 s.setLook('blue-hour');assert.ok(Math.abs(s.ground.material.normalScale.x-.65*.36)<1e-9);s.artUniforms.uWind.value.set(.00042,.32,.32,12);s.setLook('blue-hour');assert.equal(s.artUniforms.uWind.value.x,0);s.dispose();
});

test('gallery ignores stale imports and recreates disposed canvases',async()=>{
 const elements=[];class Element{constructor(tag){this.tag=tag;this.children=[];this.events={};this.dataset={};this.style={setProperty(){}};this.classList={add(){},remove(){}};elements.push(this);}append(...xs){for(const x of xs){x.parent=this;this.children.push(x);}}addEventListener(n,f){this.events[n]=f;}replaceWith(next){const i=this.parent.children.indexOf(this);this.parent.children[i]=next;next.parent=this.parent;}getContext(){return {clearRect(){}};}}
 const root=new Element('root'),pending=[],made=[];let disposed=0;
 class Scene{constructor(canvas){this.canvas=canvas;made.push(this);}start(){}dispose(){disposed++;}}
 const source=fs.readFileSync(new URL('../core/hub.js',import.meta.url),'utf8').replace('import { VERSIONS, GROUPS } from "./versions.js";','').replace('await import(`../v/${version.id}/scene.js`)','await loadModule(version.id)');
 vm.runInNewContext(source,{document:{getElementById:()=>root,createElement:t=>new Element(t)},VERSIONS:[{id:'puddle',group:'g',name:'Puddle',nameJa:'雨',accent:'#abc',bg:'#123'}],GROUPS:[{id:'g',title:'Rain',note:''}],loadModule:()=>new Promise(r=>pending.push(r))});
 const card=elements.find(e=>e.tag==='a');card.events.pointerenter();card.events.pointerleave();card.events.pointerenter();pending[0]({Scene});await new Promise(setImmediate);assert.equal(made.length,0);pending[1]({Scene});await new Promise(setImmediate);assert.equal(made.length,1);const old=made[0].canvas;card.events.pointerleave();assert.equal(disposed,1);card.events.pointerenter();pending[2]({Scene});await new Promise(setImmediate);assert.equal(made.length,2);assert.notEqual(made[1].canvas,old);
});
test('background material recovery clears stale errors without replacing the active ground',async()=>{const original=THREE.TextureLoader.prototype.loadAsync,s=fixture('asphalt');s.assetErrors=['pavers: temporary'];THREE.TextureLoader.prototype.loadAsync=async()=>tex();try{await s.loadGround('pavers');assert.equal(s.groundId,'asphalt');assert.equal(s.loadedGroundId,undefined);assert.equal(s.draws,0);assert.deepEqual(s.assetErrors,[]);assert.equal(s.materialCache.has('pavers'),true);}finally{THREE.TextureLoader.prototype.loadAsync=original;s.dispose();await new Promise(setImmediate);}});
