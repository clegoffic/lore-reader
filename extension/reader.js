const thread = new URLSearchParams(location.search).get("thread");

document.getElementById("lore").href = thread;

const { [thread]: mbox } = await browser.storage.local.get(thread);
const text = new Blob([mbox]).stream().pipeThrough(new DecompressionStream("gzip"));
document.getElementById("mbox").textContent = await new Response(text).text();
