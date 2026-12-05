import { Scene as LegacyScene } from './legacy-scene.js';
import { Puddle3D } from '../../core/puddle3d/scene.js';
import { StaticPuddleScene } from '../../core/puddle3d/static-scene.js';
/** Keep the previous renderer reachable at ?renderer=legacy for direct review. */
export class Scene {
 constructor(canvas){
  if(new URLSearchParams(window.location?.search??'').get('renderer')==='legacy')return new LegacyScene(canvas);
  try{return new Puddle3D(canvas);}catch(error){
   console.warn('Three.js puddle unavailable; using the labelled diagnostic fallback.',error);
   const scene=canvas.id==='scene'?new StaticPuddleScene(canvas):new LegacyScene(canvas);scene.rendererError=error.message;return scene;
  }
 }
}
