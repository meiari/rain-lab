/** Offline browser fixture: actual source/assets embedded into one HTML.
 * No server, CDP or external network. Asset URLs only are substituted.
 * This tests rendering, not deployment headers, UI, audio or real GPU speed. */
import fs from 'node:fs';import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');const entries={};const imports={};
function add(file){if(entries[file])return;let src=fs.readFileSync(path.join(root,file),'utf8');entries[file]=true;
 src=src.replace(/(from\s*|import\s*)(['"])([^'"\n]+)\2/g,(all,start,q,name)=>{if(!name.startsWith('.'))return all;const resolved=path.posix.normalize(path.posix.join(path.posix.dirname(file),name));add(resolved);return `${start}${q}rain:${resolved}${q}`;});
 if(file==='core/puddle3d/scene.js'){
  src=src.replace("const assets=new URL('../../assets/puddle3d/',import.meta.url);",'const assets=globalThis.__rainAssets;');
  src=src.replace('new URL(`${id}-${key}.webp`,assets).href','assets[`${id}-${key}.webp`]');src=src.replace("new URL('forest-slope.hdr',assets).href","assets['forest-slope.hdr']");
 }
 imports['rain:'+file]='data:text/javascript;base64,'+Buffer.from(src).toString('base64');
}
add('core/puddle3d/scene.js');const assets={};for(const file of fs.readdirSync(path.join(root,'assets/puddle3d'))){if(file.endsWith('.json'))continue;const mime=file.endsWith('webp')?'image/webp':'application/octet-stream';assets[file]=`data:${mime};base64,`+fs.readFileSync(path.join(root,'assets/puddle3d',file)).toString('base64');}
const ground=process.argv[2]||'asphalt';const out=process.argv[3]||'/tmp/rain-three-fixture.html';
fs.writeFileSync(out,`<!doctype html><html><head><style>html,body{margin:0;overflow:hidden;background:#303634}canvas{width:100vw;height:100vh;display:block}#status{position:fixed;top:0;left:0;font:11px monospace;color:white;background:#0008;z-index:9;padding:4px}</style><script>window.__rainAssets=${JSON.stringify(assets)};window.errors=[];window.onerror=(...e)=>{errors.push(e[0]);document.getElementById('status').textContent='ERROR '+e[0]};console.error=(...x)=>errors.push(x.join(' '));</script><script type="importmap">${JSON.stringify({imports})}</script></head><body><canvas></canvas><div id="status">LOADING</div><script type="module">import { Puddle3D } from 'rain:core/puddle3d/scene.js';try{const scene=new Puddle3D(document.querySelector('canvas'));await scene.ready;scene.setGroundMaterial('${ground}');await scene.ready;for(let i=0;i<240;i++)scene.update(1/60);scene.draw();const gl=scene.ctx;const ext=gl.getExtension('WEBGL_debug_renderer_info');document.getElementById('status').textContent=JSON.stringify({renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),assets:scene.assetErrors,errors:window.errors,triangles:scene.renderer.info.render.triangles});document.body.dataset.ready='true';}catch(e){document.getElementById('status').textContent='ERROR '+e.stack;}</script></body></html>`);console.log(out);
