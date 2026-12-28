const mbox = document.querySelector('a[href$="t.mbox.gz"]');
const KEPT_THREADS = 50;

async function openReader() {
  const response = await fetch(mbox.href);
  const type = response.headers.get("content-type");
  if (type !== "application/gzip") {
    throw new Error(`unexpected answer from lore (${response.status}, ${type})`);
  }
  const thread = new URL(".", mbox.href).href;
  const { recent = [] } = await browser.storage.local.get("recent");
  const threads = [thread, ...recent.filter((other) => other !== thread)];
  await browser.storage.local.remove(threads.splice(KEPT_THREADS));
  await browser.storage.local.set({ [thread]: await response.arrayBuffer(), recent: threads });
  await browser.runtime.sendMessage({ thread });
}

if (mbox) {
  const button = document.createElement("button");
  button.style.cssText = "position: fixed; top: 8px; right: 8px; padding: 12px";
  const label = "Read this thread";
  button.textContent = label;
  const open = async () => {
    button.disabled = true;
    button.textContent = "Loading…";
    try {
      await openReader();
      button.textContent = label;
    } catch (error) {
      button.textContent = `Failed: ${error.message}`;
    }
    button.disabled = false;
  };
  button.addEventListener("click", open);
  document.body.prepend(button);
}
