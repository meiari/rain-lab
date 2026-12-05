import {bindManualDrops} from './manual-drops.js';
import {LOOKS,PROPOSAL_IDS,PROTOTYPE_IDS,normalizeLook,CAMERA_LABEL} from './looks.js';
/** Never stop/restart the rain audio when changing a look. Non-WebGL browsers
 * get explicit diagnostic artwork and, for motion studies, an optional silent
 * diagnostic clip. Visual controls that cannot affect that clip are hidden. */
export const shouldApplyLook=(current,next,userChoice=false)=>current!==next||userChoice;
export const nearestDiagnosticStage=stage=>Math.round(Math.min(1,Math.max(0,Number.isFinite(stage)?stage:.5))*2)*50;
export function createLookPanel(scene){
 const params=new URLSearchParams(location.search);if(params.get('renderer')==='legacy'){document.querySelector('.plate__id').textContent='LEGACY / 以前の描画';document.querySelector('.plate__description').textContent='以前の水面描画との比較用です。';return ()=>{};}
 const panel=document.createElement('section');panel.className='puddle-looks';panel.setAttribute('aria-label','雨の情景を選ぶ');
 const heading=document.createElement('p');heading.textContent='THREE MOODS · 見下ろす雨';panel.append(heading);
 const buttons=[];
 function addButton(id,mount){const p=LOOKS[id],b=document.createElement('button');b.type='button';b.textContent=`${p.number} ${p.name}`;b.setAttribute('aria-label',`${p.number} ${p.name}`);b.addEventListener('click',()=>apply(id,true));mount.append(b);buttons.push([id,b]);}
 for(const id of PROPOSAL_IDS)addButton(id,panel);
 if(PROTOTYPE_IDS.length){const extra=document.createElement('details');extra.className='puddle-extra-looks';const summary=document.createElement('summary');summary.textContent='追加の試作';extra.append(summary);for(const id of PROTOTYPE_IDS)addButton(id,extra);panel.append(extra);}
 const compare=document.createElement('a');compare.href='./looks/';compare.textContent='情景を並べて見る ↗';panel.append(compare);
 const motionButton=document.createElement('button');motionButton.className='puddle-diagnostic-motion';motionButton.type='button';motionButton.hidden=true;panel.append(motionButton);document.body.append(panel);
 const manualPanel=document.createElement('div');manualPanel.className='puddle-manual';manualPanel.hidden=true;const manualButton=document.createElement('button');manualButton.type='button';manualButton.textContent='中央に一滴置く';const manualNote=document.createElement('small');manualNote.setAttribute('role','status');manualNote.setAttribute('aria-live','polite');manualPanel.append(manualButton,manualNote);panel.append(manualPanel);
 const onManualResult=accepted=>{if(accepted)manualNote.textContent=scene.motionPaused?'停止中：波紋を静止表示しています':'水面へのタップでも、一滴ずつ置けます';};manualButton.addEventListener('click',()=>onManualResult(scene.placeManualDrop?.()));const removeManual=scene.fallback?()=>{}:bindManualDrops(scene,{onResult:onManualResult});
 const title=document.querySelector('.plate h1'),caption=document.querySelector('.plate__id'),description=document.querySelector('.plate__description');
 const camera=document.createElement('small');camera.className='puddle-camera-note';document.querySelector('.plate').append(camera);
 let poster=null,notice=null,currentId=null;
 const stagePanel=document.createElement('label');stagePanel.className='puddle-water-stage';stagePanel.hidden=true;stagePanel.textContent='水が集まる段階';
 const stageOutput=document.createElement('output');const stageInput=document.createElement('input');stageInput.type='range';stageInput.min='0';stageInput.max='100';stageInput.setAttribute('aria-label','水が集まる段階');const stageNote=document.createElement('small');stagePanel.append(stageOutput,stageInput,stageNote);panel.append(stagePanel);
 function showStage(value){const percent=poster?nearestDiagnosticStage(value):Math.round(value*100);stageInput.value=String(percent);stageOutput.textContent=LOOKS[currentId]?.wetting?Math.round(percent/100*LOOKS[currentId].wetting.duration)+'秒':percent+'%';stageInput.setAttribute('aria-valuetext',stageOutput.textContent);if(poster&&currentId&&(LOOKS[currentId].level||LOOKS[currentId].wetting))poster.src=new URL(`../../docs/puddle3d/looks/${currentId}-stage-${percent}.webp`,import.meta.url).href;}
 const currentStage=()=>LOOKS[currentId]?.wetting?scene.getAbsorptionStage?.():scene.getWaterStage?.();
 stageInput.addEventListener('input',()=>{const value=Number(stageInput.value)/100;if(!poster){if(LOOKS[currentId]?.wetting)scene.setAbsorptionStage?.(value);else scene.setWaterStage?.(value);}showStage(value);const url=new URL(location.href);url.searchParams.set('stage',String(value));history.replaceState(null,'',url);});
 const onStageChange=()=>{const value=currentStage();if(!poster&&value!==null&&value!==undefined&&!stagePanel.hidden)showStage(value);};scene.canvas.addEventListener('rainwaterstagechange',onStageChange);scene.canvas.addEventListener('rainabsorptionstagechange',onStageChange);
 if(scene.fallback){
  scene.stop();scene.motionPaused=true;
  poster=document.createElement('img');poster.className='puddle-art-poster';poster.dataset.rainScene='';poster.alt='固定俯瞰カメラで描いた演出比較画像';document.body.insertBefore(poster,scene.canvas);
  scene.canvas.hidden=true;scene.canvas.style.display='none';if(scene.fallback.canvas){scene.fallback.canvas.hidden=true;scene.fallback.canvas.style.display='none';}
  for(const element of document.querySelectorAll('.rain-weather,.rain-materials'))element.hidden=true;
  notice=document.createElement('p');notice.className='puddle-static-notice';document.body.append(notice);
 }
 motionButton.addEventListener('click',async()=>{
  if(poster?.tagName!=='VIDEO')return;
  if(poster.paused){try{await poster.play();motionButton.textContent='診断動画を一時停止';motionButton.setAttribute('aria-pressed','true');}catch{motionButton.textContent='動画を再生できませんでした';}}
  else{poster.pause();motionButton.textContent='水面の動きを見る（診断動画）';motionButton.setAttribute('aria-pressed','false');}
 });
 function apply(id,updateUrl){
  id=normalizeLook(id);currentId=id;const p=LOOKS[id];if(scene.setLook&&shouldApplyLook(scene.lookId,id,updateUrl))scene.setLook(id);
  document.body.dataset.puddleLook=id;document.body.style.setProperty('--look-accent',p.accent);document.body.style.setProperty('--look-background',p.background);
  for(const[key,b]of buttons)b.setAttribute('aria-pressed',String(key===id));
  title.textContent=p.name;caption.textContent=`${p.number} / ${p.english}`;description.textContent=p.subtitle;camera.textContent=id==='study'?'前回の斜め構図 · 比較用':CAMERA_LABEL;
  if(poster){
   const src=new URL(id==='study'?'../../docs/puddle3d/asphalt-egl.webp':`../../docs/puddle3d/looks/${id}.webp`,import.meta.url).href;
   const kind=p.motion?'VIDEO':'IMG';if(poster.tagName!==kind){poster.pause?.();const next=document.createElement(kind.toLowerCase());next.className='puddle-art-poster';next.dataset.rainScene='';poster.replaceWith(next);poster=next;}
   if(p.motion){poster.pause();poster.poster=src;poster.muted=true;poster.loop=true;poster.playsInline=true;poster.preload='metadata';poster.src=new URL(`../../docs/puddle3d/looks/${p.motion}`,import.meta.url).href;poster.setAttribute('aria-label','EGL描画診断の無音動画');}
   else{poster.src=src;poster.alt='固定俯瞰カメラで描いた演出比較画像';}
   motionButton.hidden=!p.motion;motionButton.textContent='水面の動きを見る（診断動画）';motionButton.setAttribute('aria-pressed','false');
   notice.textContent=p.motion?'3D非対応：EGL描画診断の画像・無音動画を表示します。実機性能や雨音との同期を示すものではありません。':'このブラウザは3D非対応のため、構図確認用の静止画を表示しています。音声は再生できます。';
  }
  manualPanel.hidden=!p.manual;manualButton.hidden=Boolean(poster);manualNote.textContent=poster?'3D非対応：タップの例は診断動画で確認できます':'水面をタップ、またはボタンで一滴。音声の再生状態は変わりません';
  stagePanel.hidden=!(p.level||p.wetting);if(p.level||p.wetting){const control=p.level??p.wetting,label=p.wetting?'地面に染みる段階':'水が集まる段階';stagePanel.firstChild.textContent=label;stageInput.setAttribute('aria-label',label);stageInput.step=poster?'50':'1';stageNote.textContent=poster?(p.wetting?'0・90・180秒 のEGL診断画像':'0・50・100% のEGL診断画像'):p.wetting?'0–180秒の吸水比較 · 水位は固定':'雨の強さで、たまる速さが変わります';const requested=!updateUrl&&params.has('stage')?Number(params.get('stage')):control.initial;const value=poster?(Number.isFinite(requested)?requested:control.initial):currentStage();showStage(value);}
  if(updateUrl){const url=new URL(location.href);url.searchParams.set('look',id);url.searchParams.delete('ground');url.searchParams.delete('stage');history.replaceState(null,'',url);}
 }
 const materialPanel=document.querySelector('.rain-materials');const layoutObserver=materialPanel?new ResizeObserver(()=>{materialPanel.style.top=`${Math.min(Math.ceil(panel.getBoundingClientRect().bottom+14),window.innerHeight-65)}px`;}):null;layoutObserver?.observe(panel);
 apply(normalizeLook(params.get('look')),false);
 return ()=>{removeManual();layoutObserver?.disconnect();scene.canvas.removeEventListener('rainwaterstagechange',onStageChange);scene.canvas.removeEventListener('rainabsorptionstagechange',onStageChange);poster?.pause?.();panel.remove();camera.remove();poster?.remove();notice?.remove();};
}
