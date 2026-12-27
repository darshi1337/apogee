// PDF export. The popup cannot print, so the HTML export is handed to an
// extension tab in memory: no storage, nothing in the URL.
import { EXPORT_CSS } from "../lib/util/exportHtml.js";

const TARGET = "export-print";
const READY = "print-ready";

// Resolves once the new tab holds the document. The tab stays in the background
// until then, because activating it closes the popup.
export async function openPrintTab(api, html, { timeoutMs = 10_000 } = {}) {
  const url = api.runtime.getURL("ui/print.html");
  let listener;
  let timer;
  const handedOff = new Promise((resolve, reject) => {
    listener = (message, sender, sendResponse) => {
      if (message?.target !== TARGET || message.action !== READY) return false;
      if (sender?.id !== api.runtime.id || sender.url !== url) return false;
      sendResponse({ html });
      resolve();
      return false;
    };
    timer = setTimeout(
      () => reject(new Error("The print tab did not answer")),
      timeoutMs,
    );
  });
  api.runtime.onMessage.addListener(listener);
  try {
    await api.tabs.create({ url, active: false });
    await handedOff;
  } finally {
    clearTimeout(timer);
    api.runtime.onMessage.removeListener(listener);
  }
}

// The print tab's side. Its title stays generic: it goes into history.
export async function showPrintPage({ api, window, t }) {
  const { document } = window;
  document.title = t("exportPrintTitle");
  const answer = await api.runtime
    .sendMessage({ target: TARGET, action: READY })
    .catch(() => null);
  if (!answer?.html) {
    document.body.textContent = t("exportPrintEmpty");
    return;
  }
  const parsed = new window.DOMParser().parseFromString(
    answer.html,
    "text/html",
  );
  for (const name of ["lang", "dir"]) {
    const value = parsed.documentElement.getAttribute(name);
    if (value) document.documentElement.setAttribute(name, value);
  }
  document.body.replaceChildren(...parsed.body.childNodes);
  // The extension CSP blocks the export's inline <style>.
  const sheet = new window.CSSStyleSheet();
  sheet.replaceSync(EXPORT_CSS);
  document.adoptedStyleSheets = [sheet];

  const tab = await api.tabs.getCurrent();
  await api.tabs.update(tab.id, { active: true });
  // From a private window the tab lands in a normal one, behind it.
  await api.windows?.update(tab.windowId, { focused: true });
  window.print();
}
