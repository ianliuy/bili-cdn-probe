/* global BILI_CDN_NODES */
(function installBiliCdnProbe(root) {
  "use strict";
  if (root.__BILI_CDN_PROBE_INSTALLED__) return;
  root.__BILI_CDN_PROBE_INSTALLED__ = true;

  const DEFAULT_HOST = "upos-sz-mirrorhwb.bilivideo.com";
  const PLAYINFO_KEYS = ["__playinfo__", "__INITIAL_STATE__"];
  const HOST_RE = /\/\/upos-[a-z0-9-]+\.bilivideo\.com\//g;
  const MEDIA_RE = /\.(m4s|mp4|flv|m3u8)(?:$|[?#])/i;
  const nativeFetch = root.fetch && root.fetch.bind(root);
  const NativeXHR = root.XMLHttpRequest;
  const nativeJsonParse = root.JSON.parse;
  const discoveredHosts = new Set();
  let sampleUrl = "";

  function setting(name, fallback) {
    try {
      const value = root.localStorage.getItem(`bcp_${name}`);
      return value == null ? fallback : value;
    } catch (_) {
      return fallback;
    }
  }

  function enabled() {
    return setting("enabled", "1") === "1";
  }

  function targetHost() {
    return setting("host", DEFAULT_HOST);
  }

  function isSafeTarget(host) {
    const clean = String(host || "").toLowerCase();
    return BILI_CDN_NODES.some((node) => node.host === clean && node.safe && clean.endsWith(".bilivideo.com"));
  }

  function rewriteText(text) {
    if (!enabled()) return text;
    const host = targetHost();
    if (!isSafeTarget(host)) return text;
    return String(text).replace(HOST_RE, `//${host}/`);
  }

  function rememberUrl(value) {
    if (typeof value !== "string" || !MEDIA_RE.test(value)) return;
    let url;
    try {
      url = new URL(value);
    } catch (_) {
      return;
    }
    if (!/(bilivideo|akamaized)/i.test(url.hostname)) return;
    discoveredHosts.add(url.hostname.toLowerCase());
    if (!sampleUrl && /bilivideo\.com$/i.test(url.hostname)) sampleUrl = value;
  }

  function walk(value, depth, seen) {
    if (depth > 20 || value == null) return;
    if (typeof value === "string") {
      rememberUrl(value);
      return;
    }
    if (typeof value !== "object" || seen.has(value)) return;
    seen.add(value);
    if (Array.isArray(value)) {
      for (const item of value) walk(item, depth + 1, seen);
      return;
    }
    for (const key of Object.keys(value)) walk(value[key], depth + 1, seen);
  }

  function rewriteObject(value) {
    try {
      walk(value, 0, new WeakSet());
      return nativeJsonParse(rewriteText(JSON.stringify(value)));
    } catch (_) {
      return value;
    }
  }

  function interceptPlayInfo(name) {
    try {
      let current = root[name] ? rewriteObject(root[name]) : root[name];
      Object.defineProperty(root, name, {
        configurable: true,
        enumerable: true,
        get() {
          return current;
        },
        set(value) {
          current = rewriteObject(value);
        }
      });
    } catch (_) {}
  }

  function shouldRewriteResponse(url, text) {
    return enabled()
      && typeof url === "string"
      && (/\/playurl/.test(url) || /\/x\/player/.test(url) || /\/pgc\/player/.test(url))
      && typeof text === "string"
      && /(bilivideo|akamaized|upgcxcode)/.test(text);
  }

  if (nativeFetch) {
    root.fetch = function patchedFetch(input, init) {
      const reqUrl = typeof input === "string" ? input : input && input.url || "";
      return nativeFetch(input, init).then((response) => {
        const contentType = response.headers && response.headers.get("content-type") || "";
        if (contentType && !/json|text/.test(contentType)) return response;
        return response.clone().text().then((text) => {
          if (!shouldRewriteResponse(reqUrl, text)) return response;
          let parsed;
          try {
            parsed = nativeJsonParse(text);
          } catch (_) {
            return response;
          }
          const rewritten = JSON.stringify(rewriteObject(parsed));
          if (rewritten === text) return response;
          const headers = new Headers(response.headers);
          headers.delete("content-length");
          return new Response(rewritten, {
            status: response.status,
            statusText: response.statusText,
            headers
          });
        }).catch(() => response);
      });
    };
  }

  if (NativeXHR) {
    const open = NativeXHR.prototype.open;
    const send = NativeXHR.prototype.send;
    NativeXHR.prototype.open = function patchedOpen(method, url) {
      this.__bcpUrl = typeof url === "string" ? url : "";
      return open.apply(this, arguments);
    };
    NativeXHR.prototype.send = function patchedSend() {
      this.addEventListener("load", () => {
        const text = this.responseText;
        if (!shouldRewriteResponse(this.__bcpUrl, text)) return;
        let parsed;
        try {
          parsed = nativeJsonParse(text);
        } catch (_) {
          return;
        }
        const rewritten = JSON.stringify(rewriteObject(parsed));
        if (rewritten === text) return;
        try {
          Object.defineProperty(this, "responseText", { configurable: true, get: () => rewritten });
          Object.defineProperty(this, "response", { configurable: true, get: () => this.responseType === "json" ? nativeJsonParse(rewritten) : rewritten });
        } catch (_) {}
      });
      return send.apply(this, arguments);
    };
  }

  root.JSON.parse = function patchedJsonParse(text) {
    const parsed = nativeJsonParse.apply(this, arguments);
    if (typeof text === "string" && /(bilivideo|akamaized|upgcxcode)/.test(text)) {
      return rewriteObject(parsed);
    }
    return parsed;
  };

  for (const key of PLAYINFO_KEYS) interceptPlayInfo(key);

  document.addEventListener("bcp-settings", (event) => {
    const detail = event.detail || {};
    try {
      if (detail.enabled != null) root.localStorage.setItem("bcp_enabled", detail.enabled ? "1" : "0");
      if (detail.host) root.localStorage.setItem("bcp_host", detail.host);
    } catch (_) {}
  });

  document.addEventListener("bcp-get-sample", () => {
    document.dispatchEvent(new CustomEvent("bcp-sample", {
      detail: {
        sampleUrl,
        discoveredHosts: Array.from(discoveredHosts)
      }
    }));
  });
})(window);
