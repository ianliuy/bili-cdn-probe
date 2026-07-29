(function installBridge() {
  "use strict";

  function pushSettings() {
    chrome.storage.local.get({
      enabled: true,
      selectedHost: "upos-sz-mirrorhwb.bilivideo.com",
      autoHost: "",
      mode: "auto"
    }, (settings) => {
      const host = settings.mode === "auto"
        ? (settings.autoHost || settings.selectedHost)
        : settings.selectedHost;
      document.dispatchEvent(new CustomEvent("bcp-settings", {
        detail: { enabled: !!settings.enabled, host }
      }));
    });
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && (changes.enabled || changes.selectedHost || changes.autoHost || changes.mode)) {
      pushSettings();
    }
  });

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || message.type !== "bcp-get-page-sample") return false;
    let settled = false;
    function reply(payload) {
      if (settled) return;
      settled = true;
      sendResponse(payload);
    }
    const timer = setTimeout(() => reply({ sampleUrl: "", discoveredHosts: [] }), 800);
    document.addEventListener("bcp-sample", function onSample(event) {
      clearTimeout(timer);
      reply(event.detail || { sampleUrl: "", discoveredHosts: [] });
    }, { once: true });
    document.dispatchEvent(new CustomEvent("bcp-get-sample"));
    return true;
  });

  pushSettings();
})();
