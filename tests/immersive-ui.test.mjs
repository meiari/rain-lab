import test from 'node:test';
import assert from 'node:assert/strict';
import {shortcutAction, collectUiRoots, createImmersiveUi} from '../core/immersive-ui.js';

class Element {
  constructor(tag, doc) { this.tagName=tag.toUpperCase();this.doc=doc;this.children=[];this.attrs=new Map();this.listeners={};this.inert=false;this.isConnected=true; }
  append(...nodes) {for(const n of nodes){n.parent=this;this.children.push(n);}}
  setAttribute(k,v){this.attrs.set(k,v);} removeAttribute(k){this.attrs.delete(k);}
  querySelector(selector){return this.children.find(n=>n.tagName==='CANVAS'||n.querySelector(selector))||null;}
  closest(){return this.inert||this.attrs.has('hidden')?this:null;}
  focus(){this.doc.activeElement=this;}
  addEventListener(t,f){this.listeners[t]=f;} removeEventListener(t){delete this.listeners[t];}
  remove(){this.isConnected=false;this.parent.children=this.parent.children.filter(n=>n!==this);}
}
function fixture(){
  const doc={listeners:{},createElement(t){return new Element(t,this);},addEventListener(t,f){this.listeners[t]=f;},removeEventListener(t){delete this.listeners[t];}};
  doc.body=doc.createElement('body');doc.head=doc.createElement('head');doc.activeElement=doc.body;
  const canvas=doc.createElement('canvas'),ui=doc.createElement('main'),debug=doc.createElement('aside');debug.setAttribute('hidden','');
  doc.body.append(canvas,ui,debug);return {doc,canvas,ui,debug};
}
test('H toggles, Esc/Tab restore; repeats, modifiers and composition do not',()=>{
  assert.equal(shortcutAction({key:'H'},false),'hide');assert.equal(shortcutAction({key:'h'},true),'show');
  for(const key of ['Escape','Tab'])assert.equal(shortcutAction({key},true),'show');
  assert.equal(shortcutAction({key:'Escape'},false),null);
  for(const flag of ['repeat','isComposing','ctrlKey','altKey','metaKey']) assert.equal(shortcutAction({key:'h',[flag]:true},false),null);
});
test('typing and form controls never trigger H',()=>{
  assert.equal(shortcutAction({key:'h',target:{isContentEditable:true}},false),null);
  assert.equal(shortcutAction({key:'h',target:{closest:()=>({})}},false),null);
});
test('canvas wrappers/fallback stay visible while sibling overlays are collected',()=>{
  const {doc,canvas,ui,debug}=fixture();const wrap=doc.createElement('div'),fallback=doc.createElement('canvas'),overlay=doc.createElement('div');
  wrap.append(fallback,overlay);doc.body.append(wrap);
  assert.deepEqual(collectUiRoots(doc.body,null),[ui,debug,overlay]);assert(!canvas.inert);
});
test('repeat hide/show preserves debug hidden state, inert state, focus and canvas',()=>{
  const {doc,canvas,ui,debug}=fixture();ui.focus();debug.inert=true;
  const mode=createImmersiveUi({doc});
  for(let i=0;i<4;i++){
    mode.hide();mode.hide();assert(mode.hidden);assert(ui.inert);assert(!canvas.inert);assert.notEqual(doc.activeElement,ui);
    mode.show();assert(!mode.hidden);assert(!ui.inert);assert(debug.inert);assert(debug.attrs.has('hidden'));assert.equal(doc.activeElement,ui);
  }
  mode.destroy();assert.equal(Object.keys(doc.listeners).length,0);
});
test('restore gesture is consumed before controls or rain placement see it',()=>{
  const {doc}=fixture();const mode=createImmersiveUi({doc});mode.hide();let stops=0,prevents=0;
  for(const type of ['pointerdown','touchstart','pointerup','touchend','click'])doc.listeners[type]({type,stopImmediatePropagation(){stops++;},preventDefault(){prevents++;}});
  assert.equal(stops,5);assert.equal(prevents,1);assert(!mode.hidden);
  mode.destroy();
});
