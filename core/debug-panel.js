/**
 * Builds the slider panel from whatever controls the audio engine declares,
 * so a version that has no thunder layer simply has no thunder slider.
 */
export function createDebugPanel(audio, { mount, toggle }) {
  mount.classList.add("rain-debug");
  mount.hidden = true;

  const title = document.createElement("h2");
  title.className = "rain-debug__title";
  title.textContent = "Audio Debug";
  mount.append(title);

  for (const control of audio.getControls()) {
    const row = document.createElement("div");
    row.className = "rain-debug__row";

    const label = document.createElement("label");
    label.className = "rain-debug__label";
    label.htmlFor = `rd-${cssId(control.id)}`;
    label.append(control.label);
    if (control.note) {
      const note = document.createElement("span");
      note.className = "rain-debug__note";
      note.textContent = control.note;
      label.append(note);
    }

    const slider = document.createElement("input");
    slider.type = "range";
    slider.className = "rain-debug__slider";
    slider.id = `rd-${cssId(control.id)}`;
    slider.min = control.min;
    slider.max = control.max;
    slider.step = control.step ?? 1;
    slider.value = control.value;

    const value = document.createElement("output");
    value.className = "rain-debug__value";
    value.textContent = control.value;

    slider.addEventListener("input", () => {
      const raw = Number(slider.value);
      value.textContent = raw;
      audio.setValue(control.id, raw);
    });

    row.append(label, slider, value);
    mount.append(row);
  }

  if (toggle) {
    toggle.setAttribute("aria-expanded", "false");
    toggle.addEventListener("click", () => {
      mount.hidden = !mount.hidden;
      toggle.setAttribute("aria-expanded", String(!mount.hidden));
    });
  }

  return mount;
}

function cssId(id) {
  return id.replace(/[^a-z0-9]+/gi, "-");
}
