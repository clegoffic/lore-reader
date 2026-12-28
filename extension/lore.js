const mbox = document.querySelector('a[href$="t.mbox.gz"]');

if (mbox) {
  const button = document.createElement("button");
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
