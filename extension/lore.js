const mbox = document.querySelector('a[href$="t.mbox.gz"]');
const KEPT_THREADS = 50;

async function openReader(followed) {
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
  await browser.runtime.sendMessage({ thread, followed });
}

function linkedMessage(anchor) {
  if (anchor.startsWith("<")) return anchor;
  const target = anchor && document.getElementById(anchor);
  const link =
    target &&
    [...document.querySelectorAll('a[href$="/raw"]')].find(
      (raw) => target.compareDocumentPosition(raw) & Node.DOCUMENT_POSITION_FOLLOWING,
    );
  const { pathname } = new URL(link ? link.href : new URL(".", mbox.href));
  return `<${decodeURIComponent(pathname.split("/").at(-2))}>`;
}

if (mbox) {
  const button = document.createElement("button");
  button.style.cssText = "position: fixed; top: 8px; right: 8px; padding: 12px";
  const label = "Read this thread";
  button.textContent = label;
  let followed;
  const open = async () => {
    button.disabled = true;
    button.textContent = "Loading…";
    try {
      await openReader(followed);
      button.textContent = label;
      followed = undefined;
    } catch (error) {
      button.textContent = `Failed: ${error.message}`;
    }
    button.disabled = false;
  };
  button.addEventListener("click", open);
  document.body.prepend(button);
  const [marked, anchor] = location.hash.match(/^#lore-reader:?(.*)$/) ?? [];
  if (marked) {
    history.replaceState(null, "", location.pathname);
    followed = linkedMessage(decodeURIComponent(anchor));
    open();
  }
}
