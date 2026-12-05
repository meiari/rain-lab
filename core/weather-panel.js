/** Public controls for visual rain only. Audio retains its existing mixer. */
export function createWeatherPanel(scene) {
  if (typeof scene.setRainSettings !== 'function') return () => {};
  const removeMaterials = typeof scene.getGroundMaterials === 'function' ? createMaterialSelector(scene) : () => {};
  const panel = document.createElement('details');
  panel.className = 'rain-weather';
  const summary = document.createElement('summary'); summary.textContent = '雨の映像を調整'; panel.append(summary);
  const status = document.createElement('p');
  const updateStatus = () => { status.textContent = scene.getRendererStatus?.() ?? (scene.fallback ? '軽量描画モード · 音量はDEBUGで調整' : '水面シミュレーション · 音量はDEBUGで調整'); };
  updateStatus();
  panel.append(status);
  function slider(key, title, min, max, step) {
    const label = document.createElement('label');
    const text = document.createElement('span'); text.textContent = title;
    const output = document.createElement('output'); output.textContent = scene.rainSettings[key];
    const input = document.createElement('input'); input.type = 'range'; input.min = min; input.max = max; input.step = step;
    input.value = scene.rainSettings[key]; input.setAttribute('aria-label', title);
    input.addEventListener('input', () => { output.textContent = scene.setRainSettings({ [key]: Number(input.value) })[key]; });
    label.append(text, output, input); panel.append(label);
  }
  slider('intensity', '雨の強さ（0で停止）', 0, 2, .05);
  const label = document.createElement('label'); label.textContent = '降らせる範囲';
  const area = document.createElement('select'); area.setAttribute('aria-label', '降らせる範囲');
  for (const [value, text] of [['all', '画面全体'], ['spot', '指定した場所']]) {
    const option = document.createElement('option'); option.value = value; option.textContent = text; area.append(option);
  }
  area.addEventListener('change', () => scene.setRainSettings({ area: area.value })); label.append(area); panel.append(label);
  slider('x', '場所：左右', 0, 1, .01); slider('y', '場所：上下', 0, 1, .01); slider('radius', '範囲の広さ', .05, .6, .01);
  const pause = document.createElement('button'); pause.type = 'button';
  const update = () => { pause.textContent = scene.running ? '映像を一時停止' : '映像を再開'; pause.setAttribute('aria-pressed', String(!scene.running)); };
  pause.addEventListener('click', () => { scene.motionPaused = !scene.motionPaused; if (scene.motionPaused) scene.stop(); else scene.start(); update(); });
  update(); panel.append(pause);
  const fallbackNotice = updateStatus;
  scene.canvas.addEventListener('rainrendererchange', fallbackNotice);
  const style = document.createElement('style'); style.textContent = `
    .rain-weather{position:fixed;z-index:35;right:1.4rem;bottom:1.4rem;width:238px;max-width:calc(100vw - 2.8rem);max-height:60vh;overflow:auto;padding:12px 15px;background:rgba(8,17,24,.88);backdrop-filter:blur(12px);border:1px solid #71828b66;border-radius:8px;color:#dbe6eb;font:12px/1.5 system-ui,sans-serif}
    .rain-weather summary{cursor:pointer;letter-spacing:.08em}.rain-weather p{font-size:10px;color:#92a8b4}.rain-weather label{display:block;margin:10px 0}.rain-weather output{float:right;color:#94cee5}.rain-weather input{display:block;width:100%;accent-color:#96cbdc}.rain-weather select,.rain-weather button{width:100%;padding:6px;background:#1d303d;color:#dbe6eb;border:1px solid #617985;border-radius:3px}.rain-weather button{cursor:pointer}.rain-weather :focus-visible{outline:2px solid #bceaff;outline-offset:3px}
    @media(max-width:600px){.rain-weather{right:1rem;bottom:1rem;width:205px}.rain-weather:not([open]){width:auto}}
  `;
  document.head.append(style); document.body.append(panel);
  return () => { scene.canvas.removeEventListener('rainrendererchange', fallbackNotice); panel.remove(); style.remove(); removeMaterials(); };
}

function createMaterialSelector(scene) {
  document.body.dataset.rainGround = scene.groundId;
  const panel = document.createElement('details'); panel.className = 'rain-materials'; panel.setAttribute('aria-label', '地面の比較');
  const title = document.createElement('summary'); title.textContent = '地面を詳しく調整'; panel.append(title);
  const buttons = [];
  for (const [id, material] of Object.entries(scene.getGroundMaterials())) {
    const button = document.createElement('button'); button.type = 'button'; button.textContent = material.label;
    button.setAttribute('aria-pressed', String(id === scene.groundId)); button.title = material.note;
    button.addEventListener('click', () => {
      const selected = scene.setGroundMaterial(id);
      for (const [key, element] of buttons) element.setAttribute('aria-pressed', String(key === selected));
      document.body.dataset.rainGround = selected;
      note.textContent = scene.getGroundMaterials()[selected].note;
      const url = new URL(window.location.href); url.searchParams.set('ground', selected); history.replaceState(null, '', url);
    });
    buttons.push([id, button]); panel.append(button);
  }
  const note = document.createElement('p'); note.className = 'rain-materials__note'; note.textContent = scene.getGroundMaterials()[scene.groundId].note; panel.append(note);
  const style = document.createElement('style'); style.textContent = `
    .rain-materials{position:fixed;top:3.8rem;left:clamp(1.4rem,5vw,3.4rem);z-index:34;padding:13px;background:#10181ee8;border:1px solid #78899455;border-radius:6px;color:#dce6ea;max-width:calc(100vw - 2.8rem);font:12px/1.5 system-ui,sans-serif}
    .rain-materials p{margin:0 0 9px;color:#aabac4;font-size:10px;letter-spacing:.12em}.rain-materials button{margin:0 5px 0 0;padding:8px 11px;background:#17232a;color:#cbd8df;border:1px solid #526771;border-radius:3px;font:inherit;cursor:pointer}.rain-materials button[aria-pressed=true]{background:#cad7dc;color:#16232b;border-color:#d9e5ea}.rain-materials button:focus-visible{outline:2px solid #bdeaff;outline-offset:3px}.rain-materials .rain-materials__note{margin:9px 0 0;font-size:11px;letter-spacing:0}
    body[data-rain-ground] .plate{background:rgba(13,22,29,.82);padding:16px 18px;border:1px solid #71828b44;border-radius:6px;max-width:min(25rem,76vw)}body[data-rain-ground] .plate p{color:#b3c0c8}body[data-rain-ground] .plate__id{color:#9db1bf}body[data-rain-ground] .rain-nav{background:#111c24d9;padding:5px 8px;border-radius:3px}body[data-rain-ground] .rain-nav__link{color:#aebfc9}
    @media(max-width:600px){.rain-materials{left:1rem;right:1rem;top:4rem;padding:9px;max-width:none}.rain-materials button{font-size:10px;padding:7px 5px;margin:0 3px 0 0}}
  `;
  document.head.append(style); document.body.append(panel);
  const syncGround=()=>{for(const[key,button]of buttons)button.setAttribute('aria-pressed',String(key===scene.groundId));document.body.dataset.rainGround=scene.groundId;note.textContent=scene.getGroundMaterials()[scene.groundId].note;};
  scene.canvas.addEventListener('raingroundchange',syncGround);
  return () => {scene.canvas.removeEventListener('raingroundchange',syncGround);panel.remove();style.remove();delete document.body.dataset.rainGround;};
}
