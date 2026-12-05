import { createImmersiveUi } from "./immersive-ui.js";
import { createWeatherPanel } from "./weather-panel.js";
import { createDebugPanel } from "./debug-panel.js";
import { neighbours, findVersion } from "./versions.js";

/**
 * Wires one version page together: scene loop, audio toggle, debug panel and
 * the shared prev/next navigation.
 */
export function createRainPage({
  versionId,
  scene,
  audio,
  playButton,
  playLabel,
  labels = { play: "雨を降らせる", stop: "雨をやませる" },
  panelMount,
  panelToggle,
  navMount,
}) {
  scene.motionPaused = Boolean(scene.initialMotionPaused || scene.setRainSettings && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  if (scene.motionPaused) { scene.resize(); scene.draw(scene.ctx); }
  else scene.start();
  const removeWeatherPanel = createWeatherPanel(scene);

  // Lightning is owned by the renderer so the flash leads the rumble.
  if ("onLightning" in scene) {
    scene.onLightning = (delay, intensity) => audio.triggerThunder(delay, intensity);
  }

  let playing = false;
  let busy = false;

  async function toggle() {
    if (busy) return;
    busy = true;
    try {
      if (playing) {
        await audio.stop();
        playing = false;
      } else {
        await audio.start();
        playing = true;
      }
      playButton.setAttribute("aria-pressed", String(playing));
      playButton.dataset.playing = String(playing);
      if (playLabel) playLabel.textContent = playing ? labels.stop : labels.play;
    } finally {
      busy = false;
    }
  }

  playButton.addEventListener("click", toggle);

  if (panelMount) createDebugPanel(audio, { mount: panelMount, toggle: panelToggle });
  if (navMount && versionId) renderNav(navMount, versionId);

  const immersiveUi = createImmersiveUi({ mount: playButton.parentElement });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) scene.stop();
    else if (!scene.motionPaused) scene.start();
  });

  return { toggle, scene, audio, removeWeatherPanel, immersiveUi };
}

function renderNav(mount, versionId) {
  const { prev, next } = neighbours(versionId);
  const current = findVersion(versionId);
  mount.classList.add("rain-nav");

  const index = document.createElement("a");
  index.href = "../../index.html";
  index.className = "rain-nav__link rain-nav__index";
  index.textContent = "← 一覧";

  const here = document.createElement("span");
  here.className = "rain-nav__current";
  here.textContent = current ? `${current.name} / ${current.nameJa}` : versionId;

  mount.append(index, here);

  if (prev) mount.append(link(prev, "◀"));
  if (next) mount.append(link(next, "▶"));
}

function link(version, arrow) {
  const anchor = document.createElement("a");
  anchor.href = `../${version.id}/index.html`;
  anchor.className = "rain-nav__link";
  anchor.textContent = `${arrow} ${version.name}`;
  return anchor;
}

