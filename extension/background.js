browser.runtime.onMessage.addListener(({ thread, followed }, { tab }) => {
  const url = browser.runtime.getURL(`reader.html?${new URLSearchParams({ thread })}`);
  if (followed) {
    browser.tabs.update(tab.id, { url: `${url}#${encodeURIComponent(followed)}` });
  } else {
    browser.tabs.create({ url });
  }
});
