import { VERSIONS, GROUPS } from "./versions.js";

const root = document.getElementById("groups");
const live = new Map();
const MAX_LIVE = 2;

for (const group of GROUPS) {
  const versions = VERSIONS.filter((version) => version.group === group.id);
  if (!versions.length) continue;

  const section = document.createElement("section");
  section.className = "group";
  section.innerHTML = `
    <div class="group__head">
      <h2 class="group__title">${group.title}</h2>
      <p class="group__note">${group.note}</p>
      <span class="group__count">${versions.length}</span>
    </div>
  `;

  const grid = document.createElement("div");
  grid.className = "grid";
  for (const version of versions) grid.append(buildCard(version));

  section.append(grid);
  root.append(section);
}

function buildCard(version) {
  const card = document.createElement("a");
  card.className = "card";
  card.href = `v/${version.id}/index.html`;
  card.style.setProperty("--card-accent", version.accent);
  card.style.setProperty("--card-bg", version.bg);

  const preview = document.createElement("div");
  preview.className = "card__preview";
  let canvas = document.createElement("canvas");
  const hint = document.createElement("span");
  hint.className = "card__hint";
  hint.textContent = "hover to preview";
  preview.append(canvas, hint);

  const body = document.createElement("div");
  body.className = "card__body";
  body.innerHTML = `
    <div class="card__head">
      <span class="card__name">${version.name}<span>${version.nameJa}</span></span>
      <span class="card__kind">${version.kind}</span>
    </div>
    <p class="card__tagline">${version.tagline}</p>
    <p class="card__sound">${version.sound}</p>
  `;

  card.append(preview, body);

  const enter=()=>{
    // A disposed WebGL context stays lost on its old canvas. A new preview gets
    // a fresh canvas rather than silently reusing a permanently lost context.
    if(canvas.dataset.rainDisposed==='true'){const next=document.createElement('canvas');canvas.replaceWith(next);canvas=next;}
    startPreview(version,canvas);
  };
  card.addEventListener("pointerenter", enter);
  card.addEventListener("focus", enter);
  card.addEventListener("pointerleave", () => stopPreview(version.id, canvas));
  card.addEventListener("blur", () => stopPreview(version.id, canvas));

  return card;
}

async function startPreview(version, canvas) {
  if (live.has(version.id)) return;

  // Previews are cheap but not free — keep only a couple alive.
  while (live.size >= MAX_LIVE) {
    const [oldest] = live.keys();
    stopPreview(oldest);
  }

  const request={pending:true};live.set(version.id, request);
  const module = await import(`../v/${version.id}/scene.js`);
  if (live.get(version.id)!==request) return; // pointer already left

  const scene = new module.Scene(canvas);
  live.set(version.id, { scene, canvas });
  scene.start();
  canvas.classList.add("is-live");
}

function stopPreview(id) {
  const entry = live.get(id);
  live.delete(id);
  if (!entry||entry.pending) return;
  entry.scene.dispose();
  entry.canvas.dataset.rainDisposed='true';
  entry.canvas.classList.remove("is-live");
  // Only the 2D versions can be cleared this way; the WebGL ones are simply
  // faded out by the class above.
  const ctx = entry.canvas.getContext("2d");
  if (ctx) ctx.clearRect(0, 0, entry.canvas.width, entry.canvas.height);
}
