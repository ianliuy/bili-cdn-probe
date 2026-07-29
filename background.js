/* global BILI_CDN_NODES */
importScripts("nodes.js");

const RULE_ID = 101;
const REFERER_RULE_ID = 102;
const AUTO_ALARM_NAME = "bcp-auto-probe";
const DEFAULT_HOST = "upos-sz-mirrorhwb.bilivideo.com";
const DEFAULT_VIDEO_URL = "https://www.bilibili.com/video/BV191dyBRE32/";
const REDIRECT_RE = "^https?://upos-[a-z0-9-]+\\.bilivideo\\.com/";
const UPOS_RE = "^https?://[^/]+\\.(?:bilivideo\\.com|akamaized\\.net)/";
const DEFAULT_SAMPLE_MB = 4;
const MIN_SAMPLE_MB = 1;
const MAX_SAMPLE_MB = 16;
const DEFAULT_PROBE_LEVEL = "safe";
const DEFAULT_GAP_MS = 1000;
const MIN_GAP_MS = 0;
const MAX_GAP_MS = 10000;
const DEFAULT_RETRY_ENABLED = false;
const DEFAULT_RETRY_DELAY_SEC = 3.5;
const MIN_RETRY_DELAY_SEC = 0;
const MAX_RETRY_DELAY_SEC = 30;
const DEFAULT_CONFIRM_TOP = 5;
const MIN_CONFIRM_TOP = 0;
const MAX_CONFIRM_TOP = 10;
const DEFAULT_AUTO_INTERVAL_MIN = 60;
const MIN_AUTO_INTERVAL_MIN = 15;
const MAX_AUTO_INTERVAL_MIN = 720;
const MIN_USABLE_BYTES_FLOOR = 512 * 1024;
const TIMEOUT_MS_FLOOR = 8000;
const JITTER_MS = 600;
let probeRunning = false;

function nodeFor(host) {
  return BILI_CDN_NODES.find((node) => node.host === String(host || "").toLowerCase());
}

function safeRedirectHost(host) {
  const node = nodeFor(host);
  return !!node && node.safe && node.host.endsWith(".bilivideo.com");
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function jittered(ms) {
  if (!(ms > 0)) return 0;
  return ms + Math.floor(Math.random() * JITTER_MS);
}

function clampNumber(value, fallback, min, max) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function normalizeProbeLevel(value) {
  return value === "quick" || value === "safe" || value === "full" ? value : DEFAULT_PROBE_LEVEL;
}

function normalizeSampleMb(value) {
  return Math.round(clampNumber(value, DEFAULT_SAMPLE_MB, MIN_SAMPLE_MB, MAX_SAMPLE_MB));
}

function normalizeGapMs(value) {
  return Math.round(clampNumber(value, DEFAULT_GAP_MS, MIN_GAP_MS, MAX_GAP_MS));
}

function normalizeRetryDelaySec(value) {
  return clampNumber(value, DEFAULT_RETRY_DELAY_SEC, MIN_RETRY_DELAY_SEC, MAX_RETRY_DELAY_SEC);
}

function normalizeConfirmTop(value) {
  return Math.round(clampNumber(value, DEFAULT_CONFIRM_TOP, MIN_CONFIRM_TOP, MAX_CONFIRM_TOP));
}

function normalizeAutoIntervalMin(value) {
  return Math.round(clampNumber(value, DEFAULT_AUTO_INTERVAL_MIN, MIN_AUTO_INTERVAL_MIN, MAX_AUTO_INTERVAL_MIN));
}

function probeByteConfig(sampleMb) {
  const mb = normalizeSampleMb(sampleMb);
  const sampleBytes = mb * 1024 * 1024;
  return {
    sampleMb: mb,
    sampleBytes,
    minUsableBytes: Math.max(MIN_USABLE_BYTES_FLOOR, Math.floor(sampleBytes / 4)),
    timeoutMs: Math.max(TIMEOUT_MS_FLOOR, mb * 2500)
  };
}

function probeTimingConfig(options) {
  const gapMs = normalizeGapMs(options && options.gapMs);
  const retryDelaySec = normalizeRetryDelaySec(options && options.retryDelaySec);
  return {
    gapMs,
    retryEnabled: !!(options && options.retryEnabled),
    retryDelaySec,
    retryDelayMs: Math.round(retryDelaySec * 1000)
  };
}

async function getProbeConfigFromStorage(prefix) {
  const defaults = prefix === "auto"
    ? { autoLevel: DEFAULT_PROBE_LEVEL, sampleMb: DEFAULT_SAMPLE_MB, gapMs: DEFAULT_GAP_MS, retryEnabled: DEFAULT_RETRY_ENABLED, retryDelaySec: DEFAULT_RETRY_DELAY_SEC, confirmTop: DEFAULT_CONFIRM_TOP }
    : { probeLevel: DEFAULT_PROBE_LEVEL, sampleMb: DEFAULT_SAMPLE_MB, gapMs: DEFAULT_GAP_MS, retryEnabled: DEFAULT_RETRY_ENABLED, retryDelaySec: DEFAULT_RETRY_DELAY_SEC, confirmTop: DEFAULT_CONFIRM_TOP };
  const stored = await chrome.storage.local.get(defaults);
  return {
    level: normalizeProbeLevel(prefix === "auto" ? stored.autoLevel : stored.probeLevel),
    sampleMb: normalizeSampleMb(stored.sampleMb),
    gapMs: normalizeGapMs(stored.gapMs),
    retryEnabled: !!stored.retryEnabled,
    retryDelaySec: normalizeRetryDelaySec(stored.retryDelaySec),
    confirmTop: normalizeConfirmTop(stored.confirmTop)
  };
}

async function getSettings() {
  const data = await chrome.storage.local.get({
    enabled: true,
    selectedHost: DEFAULT_HOST,
    autoHost: "",
    mode: "auto"
  });
  return data;
}

async function applyRules() {
  const settings = await getSettings();
  const host = settings.mode === "auto" ? (settings.autoHost || settings.selectedHost || DEFAULT_HOST) : (settings.selectedHost || DEFAULT_HOST);
  const rules = [];

  if (settings.enabled && safeRedirectHost(host)) {
    rules.push({
      id: RULE_ID,
      priority: 2,
      action: { type: "redirect", redirect: { transform: { host } } },
      condition: {
        regexFilter: REDIRECT_RE,
        excludedRequestDomains: [host],
        resourceTypes: ["media", "xmlhttprequest", "other", "object"]
      }
    });
  }

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [RULE_ID, REFERER_RULE_ID],
    addRules: rules
  });
}

async function enterProbeMode() {
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [RULE_ID, REFERER_RULE_ID],
    addRules: [{
      id: REFERER_RULE_ID,
      priority: 1,
      action: {
        type: "modifyHeaders",
        requestHeaders: [{ header: "Referer", operation: "set", value: "https://www.bilibili.com/" }]
      },
      condition: {
        regexFilter: UPOS_RE,
        resourceTypes: ["media", "xmlhttprequest", "other", "object"]
      }
    }]
  });
}

async function exitProbeMode() {
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: [REFERER_RULE_ID] });
  await applyRules();
}

function sortVideosByBandwidth(playinfo) {
  const dash = playinfo && playinfo.data && playinfo.data.dash;
  if (!dash || !Array.isArray(dash.video)) return [];
  return dash.video.slice().sort((a, b) => (b.bandwidth || 0) - (a.bandwidth || 0));
}

async function getDefaultSample() {
  try {
    const response = await fetch(DEFAULT_VIDEO_URL, { credentials: "include", cache: "no-store" });
    const html = await response.text();
    const marker = "window.__playinfo__=";
    const start = html.indexOf(marker);
    if (start < 0) return null;
    let end = html.indexOf("</script>", start);
    if (end < 0) end = html.length;
    let text = html.slice(start + marker.length, end).trim();
    if (text.endsWith(";")) text = text.slice(0, -1);
    const playinfo = JSON.parse(text);
    const videos = sortVideosByBandwidth(playinfo);
    const picked = videos.find((item) => /bilivideo\.com/.test(item.baseUrl || item.base_url || "")) || videos[0];
    return picked && (picked.baseUrl || picked.base_url) || null;
  } catch (_) {
    return null;
  }
}

function withHost(sampleUrl, host) {
  const url = new URL(sampleUrl);
  url.protocol = "https:";
  url.host = host;
  if (!host.includes(":")) url.port = "";
  return url.toString();
}

async function measureHost(host, sampleUrl, byteConfig) {
  let url;
  try {
    url = withHost(sampleUrl, host);
  } catch (_) {
    return { host, ok: false, mbps: null, bytes: 0, status: "bad-url", safe: safeRedirectHost(host) };
  }

  const controller = new AbortController();
  const started = performance.now();
  const timer = setTimeout(() => controller.abort(), byteConfig.timeoutMs);
  let bytes = 0;
  let status = "ok";
  let latencyMs = null;

  try {
    const response = await fetch(url, {
      cache: "no-store",
      signal: controller.signal,
      headers: { Range: `bytes=0-${byteConfig.sampleBytes - 1}` }
    });
    if (response.status >= 400) {
      clearTimeout(timer);
      return { host, ok: false, mbps: null, bytes: 0, status: `HTTP ${response.status}`, safe: safeRedirectHost(host) };
    }
    const reader = response.body && response.body.getReader && response.body.getReader();
    if (!reader) {
      clearTimeout(timer);
      return { host, ok: false, mbps: null, bytes: 0, status: "no-body", safe: safeRedirectHost(host) };
    }
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      if (latencyMs == null) latencyMs = performance.now() - started;
      bytes += chunk.value ? chunk.value.length : 0;
      if (bytes >= byteConfig.sampleBytes) {
        controller.abort();
        break;
      }
    }
  } catch (error) {
    if (!error || error.name !== "AbortError") status = "failed";
  } finally {
    clearTimeout(timer);
  }

  const elapsed = Math.max(1, performance.now() - started);
  const mbps = bytes > 0 ? (bytes / 1048576) / (elapsed / 1000) : null;
  const ok = bytes >= byteConfig.minUsableBytes;
  return {
    host,
    ok,
    mbps: ok ? mbps : null,
    latencyMs: latencyMs == null ? null : Math.round(latencyMs),
    bytes,
    status: ok ? status : (bytes > 0 ? "unstable" : status),
    safe: safeRedirectHost(host)
  };
}

async function measureNode(node, sampleUrl, timingConfig, byteConfig) {
  const first = await measureHost(node.host, sampleUrl, byteConfig);
  if (first.ok) return first;
  if (!timingConfig.retryEnabled) return first;

  await sleep(jittered(timingConfig.retryDelayMs));
  const second = await measureHost(node.host, sampleUrl, byteConfig);
  if (second.ok) {
    second.retried = true;
    second.status = `${second.status} after retry`;
    return second;
  }

  second.status = `${first.status}/${second.status}`;
  second.retried = true;
  return second;
}

function maxLatency(first, second) {
  const values = [first, second].filter((value) => typeof value === "number");
  return values.length ? Math.max(...values) : null;
}

function applyConfirmation(result, confirmation) {
  result.confirmed = true;
  result.peakMbps = result.mbps;
  result.peakLatencyMs = result.latencyMs;
  result.confirmMbps = confirmation.ok ? confirmation.mbps : null;
  result.confirmLatencyMs = confirmation.latencyMs;
  result.confirmStatus = confirmation.status;

  if (!confirmation.ok) {
    result.ok = false;
    result.mbps = null;
    result.latencyMs = maxLatency(result.peakLatencyMs, confirmation.latencyMs);
    result.status = `unstable/${confirmation.status || "failed"}`;
    return result;
  }

  result.mbps = Math.min(result.peakMbps, confirmation.mbps);
  result.latencyMs = maxLatency(result.peakLatencyMs, confirmation.latencyMs);
  result.status = "confirmed";
  return result;
}

function candidateNodes(level, discoveredHosts) {
  const byHost = new Map();

  for (const node of BILI_CDN_NODES) {
    if (level === "full" || (level === "safe" && node.safe) || (level === "quick" && node.group === "core")) {
      byHost.set(node.host, node);
    }
  }

  for (const host of discoveredHosts || []) {
    const clean = String(host || "").toLowerCase();
    if (!clean) continue;
    if (!byHost.has(clean)) {
      const observedSafe = clean.endsWith(".bilivideo.com");
      if (level === "quick") continue;
      if (level === "safe" && !observedSafe) continue;
      byHost.set(clean, {
        host: clean,
        label: `Observed: ${clean}`,
        group: "observed",
        safe: observedSafe
      });
    }
  }

  return Array.from(byHost.values());
}

async function runProbe(options) {
  if (probeRunning) return;
  probeRunning = true;
  let probeModeEntered = false;

  try {
    const fallbackConfig = await getProbeConfigFromStorage(options && options.source === "auto" ? "auto" : "manual");
    const level = normalizeProbeLevel(options && options.level || fallbackConfig.level);
    const byteConfig = probeByteConfig(options && options.sampleMb || fallbackConfig.sampleMb);
    const confirmTop = normalizeConfirmTop(options && options.confirmTop != null ? options.confirmTop : fallbackConfig.confirmTop);
    const timingConfig = probeTimingConfig({
      gapMs: options && options.gapMs != null ? options.gapMs : fallbackConfig.gapMs,
      retryEnabled: options && options.retryEnabled != null ? options.retryEnabled : fallbackConfig.retryEnabled,
      retryDelaySec: options && options.retryDelaySec != null ? options.retryDelaySec : fallbackConfig.retryDelaySec
    });
    let sampleUrl = options && options.sampleUrl || null;
    const discoveredHosts = options && options.discoveredHosts || [];
    const source = options && options.source === "auto" ? "auto" : "manual";

    await chrome.storage.local.set({
      probe: { status: "running", level, source, results: [], startedAt: Date.now(), sampleMb: byteConfig.sampleMb, confirmTop }
    });

    await enterProbeMode();
    probeModeEntered = true;

    if (!sampleUrl) sampleUrl = await getDefaultSample();
    if (!sampleUrl) {
      await chrome.storage.local.set({
        probe: { status: "error", level, message: "No playable sample URL found. Open a Bilibili video page and try again.", results: [], finishedAt: Date.now() }
      });
      return;
    }

    const candidates = candidateNodes(level, discoveredHosts);
    const results = [];

    for (let index = 0; index < candidates.length; index += 1) {
      const node = candidates[index];
      await chrome.storage.local.set({
        probe: {
          status: "running",
          level,
          source,
          currentHost: node.host,
          results: results.slice().sort(compareResults),
          total: candidates.length,
          startedAt: Date.now(),
          pacingMs: timingConfig.gapMs,
          retryEnabled: timingConfig.retryEnabled,
          retryDelaySec: timingConfig.retryDelaySec,
          confirmTop,
          sampleMb: byteConfig.sampleMb
        }
      });

      const result = await measureNode(node, sampleUrl, timingConfig, byteConfig);
      result.label = node.label;
      result.group = node.group;
      results.push(result);
      await chrome.storage.local.set({
        probe: {
          status: "running",
          level,
          source,
          currentHost: "",
          results: results.slice().sort(compareResults),
          total: candidates.length,
          startedAt: Date.now(),
          pacingMs: timingConfig.gapMs,
          retryEnabled: timingConfig.retryEnabled,
          retryDelaySec: timingConfig.retryDelaySec,
          confirmTop,
          sampleMb: byteConfig.sampleMb
        }
      });

      if (index < candidates.length - 1) {
        await sleep(jittered(timingConfig.gapMs));
      }
    }

    const confirmTargets = confirmTop > 0
      ? results.slice().sort(compareResults).filter((item) => item.ok && item.safe).slice(0, confirmTop)
      : [];
    for (let index = 0; index < confirmTargets.length; index += 1) {
      const result = confirmTargets[index];
      await chrome.storage.local.set({
        probe: {
          status: "running",
          phase: "confirming",
          level,
          source,
          currentHost: result.host,
          results: results.slice().sort(compareResults),
          total: candidates.length,
          confirmDone: index,
          confirmTotal: confirmTargets.length,
          startedAt: Date.now(),
          pacingMs: timingConfig.gapMs,
          retryEnabled: timingConfig.retryEnabled,
          retryDelaySec: timingConfig.retryDelaySec,
          confirmTop,
          sampleMb: byteConfig.sampleMb
        }
      });

      const confirmation = await measureNode({ host: result.host }, sampleUrl, timingConfig, byteConfig);
      applyConfirmation(result, confirmation);
      await chrome.storage.local.set({
        probe: {
          status: "running",
          phase: "confirming",
          level,
          source,
          currentHost: "",
          results: results.slice().sort(compareResults),
          total: candidates.length,
          confirmDone: index + 1,
          confirmTotal: confirmTargets.length,
          startedAt: Date.now(),
          pacingMs: timingConfig.gapMs,
          retryEnabled: timingConfig.retryEnabled,
          retryDelaySec: timingConfig.retryDelaySec,
          confirmTop,
          sampleMb: byteConfig.sampleMb
        }
      });

      if (index < confirmTargets.length - 1) {
        await sleep(jittered(timingConfig.gapMs));
      }
    }

    results.sort(compareResults);
    const bestSafe = results.find((item) => item.ok && item.safe);
    const patch = {
      probe: {
        status: "done",
        level,
        source,
        results,
        bestHost: bestSafe && bestSafe.host || "",
        finishedAt: Date.now(),
        pacingMs: timingConfig.gapMs,
        retryEnabled: timingConfig.retryEnabled,
        retryDelaySec: timingConfig.retryDelaySec,
        confirmTop,
        confirmCount: confirmTargets.length,
        sampleMb: byteConfig.sampleMb
      },
      lastAutoProbeAt: source === "auto" ? Date.now() : undefined
    };
    if (patch.lastAutoProbeAt === undefined) delete patch.lastAutoProbeAt;
    if (bestSafe) {
      patch.autoHost = bestSafe.host;
      patch.selectedHost = bestSafe.host;
      patch.mode = "auto";
    }
    await chrome.storage.local.set(patch);
  } finally {
    probeRunning = false;
    if (probeModeEntered) {
      await exitProbeMode();
    } else {
      await applyRules();
    }
  }
}

async function syncAutoAlarm() {
  const stored = await chrome.storage.local.get({
    autoProbeEnabled: false,
    autoIntervalMin: DEFAULT_AUTO_INTERVAL_MIN
  });
  await chrome.alarms.clear(AUTO_ALARM_NAME);
  if (!stored.autoProbeEnabled) return;
  const interval = normalizeAutoIntervalMin(stored.autoIntervalMin);
  await chrome.alarms.create(AUTO_ALARM_NAME, {
    delayInMinutes: interval,
    periodInMinutes: interval
  });
}

function compareResults(a, b) {
  const av = a && a.ok && typeof a.mbps === "number" ? a.mbps : -1;
  const bv = b && b.ok && typeof b.mbps === "number" ? b.mbps : -1;
  if (av !== bv) return bv - av;
  if (a.safe !== b.safe) return a.safe ? -1 : 1;
  return String(a.host || "").localeCompare(String(b.host || ""));
}

chrome.runtime.onInstalled.addListener(async () => {
  const defaults = {
    enabled: true,
    mode: "auto",
    selectedHost: DEFAULT_HOST,
    probeLevel: DEFAULT_PROBE_LEVEL,
    sampleMb: DEFAULT_SAMPLE_MB,
    gapMs: DEFAULT_GAP_MS,
    retryEnabled: DEFAULT_RETRY_ENABLED,
    retryDelaySec: DEFAULT_RETRY_DELAY_SEC,
    confirmTop: DEFAULT_CONFIRM_TOP,
    autoProbeEnabled: false,
    autoIntervalMin: DEFAULT_AUTO_INTERVAL_MIN,
    autoLevel: DEFAULT_PROBE_LEVEL
  };
  const existing = await chrome.storage.local.get(Object.keys(defaults));
  const patch = {};
  for (const key of Object.keys(defaults)) {
    if (existing[key] === undefined) patch[key] = defaults[key];
  }
  if (Object.keys(patch).length) await chrome.storage.local.set(patch);
  await syncAutoAlarm();
  await applyRules();
});

chrome.runtime.onStartup.addListener(syncAutoAlarm);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.enabled || changes.mode || changes.selectedHost || changes.autoHost) applyRules();
  if (changes.autoProbeEnabled || changes.autoIntervalMin) syncAutoAlarm();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm && alarm.name === AUTO_ALARM_NAME) {
    runProbe({ source: "auto" }).catch((error) => {
      chrome.storage.local.set({
        probe: { status: "error", source: "auto", message: String(error && error.message || error), results: [], finishedAt: Date.now() }
      });
      exitProbeMode().catch(() => {});
    });
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message && message.type === "bcp-run-probe") {
    runProbe(message).catch((error) => {
      chrome.storage.local.set({
        probe: { status: "error", message: String(error && error.message || error), results: [], finishedAt: Date.now() }
      });
      exitProbeMode().catch(() => {});
    });
    sendResponse({ started: true });
    return true;
  }

  if (message && message.type === "bcp-apply-rules") {
    applyRules().then(() => sendResponse({ ok: true }));
    return true;
  }

  if (message && message.type === "bcp-get-nodes") {
    sendResponse({ nodes: BILI_CDN_NODES });
    return true;
  }

  return false;
});
