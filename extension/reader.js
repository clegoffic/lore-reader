const thread = new URLSearchParams(location.search).get("thread");

document.getElementById("lore").href = thread;
