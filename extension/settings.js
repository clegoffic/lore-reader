const form = document.getElementById("settings");
const root = document.documentElement;

function apply({ size, theme, wrap }) {
  root.style.setProperty("--size", `${size}px`);
  root.dataset.theme = theme;
  root.toggleAttribute("data-wrap", Boolean(wrap));
}

const { settings } = await browser.storage.local.get("settings");
if (settings) {
  form.elements.size.value = settings.size;
  form.elements.theme.value = settings.theme;
  form.elements.wrap.checked = Boolean(settings.wrap);
  apply(settings);
}

form.addEventListener("input", () => {
  const settings = Object.fromEntries(new FormData(form));
  apply(settings);
  browser.storage.local.set({ settings });
});
