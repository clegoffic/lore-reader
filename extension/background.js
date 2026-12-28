browser.runtime.onMessage.addListener(({ thread }) => {
  browser.tabs.create({ url: `reader.html?${new URLSearchParams({ thread })}` });
});
