import {DEFAULT_RAIN,normalizeRainSettings} from '../rain-settings.js';
import {GROUND_MATERIALS,normalizeGround} from '../ground-materials.js';
/** UI-compatible host for the explicitly labelled diagnostic artwork. It never
 * allocates legacy procedural plates or starts an invisible animation loop. */
export class StaticPuddleScene {
 constructor(canvas){this.canvas=canvas;this.running=false;this.motionPaused=true;this.fallback={canvas:null};this.rainSettings={...DEFAULT_RAIN};this.groundId=normalizeGround(new URLSearchParams(window.location?.search??'').get('ground'));this.width=0;this.height=0;this.time=0;canvas.dataset.renderer='static-diagnostic';}
 start(){this.resize();this.running=false;}
 stop(){this.running=false;}
 resize(){const r=this.canvas.getBoundingClientRect();this.width=Math.max(1,r.width);this.height=Math.max(1,r.height);}
 draw(){}
 setRainSettings(patch){this.rainSettings=normalizeRainSettings(patch,this.rainSettings);return this.rainSettings;}
 getGroundMaterials(){return GROUND_MATERIALS;}
 setGroundMaterial(id){this.groundId=normalizeGround(id);return this.groundId;}
 getRendererStatus(){return '3D非対応 · EGL診断画像で構図を確認できます';}
 dispose(){this.stop();}
}
