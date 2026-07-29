/* global BILI_CDN_NODES */
(function popup() {
  "use strict";

  const $ = (id) => document.getElementById(id);

  function nodeFor(host) {
    return BILI_CDN_NODES.find((node) => node.host === host);
  }

  function shortHost(host) {
    const node = nodeFor(host);
    return node ? `${node.label} (${node.host})` : host || "-";
  }

  function fillHosts() {
    const select = $("host");
    select.textContent = "";
    for (const node of BILI_CDN_NODES.filter((item) => item.safe)) {
      const option = document.createElement("option");
      option.value = node.host;
      option.textContent = `${node.label} - ${node.host}`;
      select.appendChild(option);
    }
  }

  function renderSettings() {
    chrome.storage.local.get({
      enabled: true,
      selectedHost: "upos-sz-mirrorhwb.bilivideo.com",
      autoHost: "",
      mode: "auto",
      probeLevel: "safe",
      sampleMb: 4,
      gapMs: 1000,
      retryEnabled: false,
      retryDelaySec: 3.5,
      confirmTop: 5,
      autoProbeEnabled: false,
      autoIntervalMin: 60,
      autoLevel: "safe",
      lastAutoProbeAt: 0,
      probe: null
    }, (settings) => {
      $("enabled").checked = !!settings.enabled;
      $("mode").value = settings.mode;
      $("host").value = settings.selectedHost;
      $("probeLevel").value = settings.probeLevel || "safe";
      $("sampleMb").value = String(settings.sampleMb || 4);
      $("gapMs").value = String(settings.gapMs == null ? 1000 : settings.gapMs);
      $("retryEnabled").checked = !!settings.retryEnabled;
      $("retryDelaySec").value = String(settings.retryDelaySec == null ? 3.5 : settings.retryDelaySec);
      $("retryDelaySec").disabled = !settings.retryEnabled;
      $("confirmTop").value = String(settings.confirmTop == null ? 5 : settings.confirmTop);
      $("autoProbeEnabled").checked = !!settings.autoProbeEnabled;
      $("autoIntervalMin").value = String(settings.autoIntervalMin || 60);
      $("autoLevel").value = settings.autoLevel || "safe";
      const active = settings.mode === "auto" ? (settings.autoHost || settings.selectedHost) : settings.selectedHost;
      $("current").textContent = settings.enabled ? shortHost(active) : "Disabled";
      $("autoStatus").textContent = settings.autoProbeEnabled
        ? `Next automatic probe runs about every ${settings.autoIntervalMin || 60} min. Last: ${formatTime(settings.lastAutoProbeAt)}`
        : "Automatic probing is off.";
      renderProbe(settings.probe);
    });
  }

  function formatTime(value) {
    if (!value) return "never";
    try {
      return new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    } catch (_) {
      return "unknown";
    }
  }

  function renderProbe(probe) {
    const state = $("probeState");
    const box = $("results");
    box.textContent = "";

    if (!probe) {
      state.textContent = "No probe yet.";
      return;
    }

    if (probe.status === "running") {
      const done = probe.results ? probe.results.length : 0;
      const total = probe.total || "?";
      const pacing = probe.pacingMs ? `, ${probe.pacingMs}ms gap` : "";
      const retry = probe.retryEnabled ? `, retry after ${probe.retryDelaySec}s` : ", no retry";
      const sample = probe.sampleMb ? `, ${probe.sampleMb}MB` : "";
      const current = probe.currentHost ? `, now: ${probe.currentHost}` : "";
      const source = probe.source === "auto" ? "auto " : "";
      if (probe.phase === "confirming") {
        state.textContent = `Confirming top safe hosts... ${probe.confirmDone || 0}/${probe.confirmTotal || "?"}${sample}${pacing}${retry}${current}`;
      } else {
        const confirm = probe.confirmTop ? `, confirm top ${probe.confirmTop}` : "";
        state.textContent = `Probing ${source}${probe.level || "safe"} pool... ${done}/${total}${sample}${pacing}${retry}${confirm}${current}`;
      }
    } else if (probe.status === "done") {
      const count = probe.results ? probe.results.length : 0;
      const sample = probe.sampleMb ? ` at ${probe.sampleMb}MB each` : "";
      const confirmed = probe.confirmCount ? ` Confirmed top ${probe.confirmCount}.` : "";
      state.textContent = probe.bestHost ? `Done. Tested ${count}${sample}.${confirmed} Stable fastest safe host: ${probe.bestHost}` : `Done. Tested ${count}${sample}.${confirmed} No safe usable host found.`;
    } else if (probe.status === "error") {
      state.textContent = probe.message || "Probe failed.";
    } else {
      state.textContent = probe.status || "No probe yet.";
    }

    const rows = (probe.results || []).slice(0, 100);
    for (const result of rows) {
      const row = document.createElement("div");
      row.className = "row";

      const host = document.createElement("div");
      host.className = "host";
      const name = document.createElement("strong");
      name.textContent = result.label || result.host;
      const sub = document.createElement("span");
      sub.textContent = result.host;
      host.append(name, sub);

      const speed = document.createElement("div");
      speed.className = `speed${result.ok ? "" : " bad"}`;
      const suffix = result.retried ? " retry" : "";
      speed.textContent = resultText(result, suffix);

      const tag = document.createElement("div");
      tag.className = `tag${result.safe ? "" : " risk"}`;
      tag.textContent = result.safe ? "safe" : "probe";

      row.append(host, speed, tag);
      box.appendChild(row);
    }
  }

  function setSetting(patch) {
    chrome.storage.local.set(patch);
  }

  async function getActiveSample() {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tab = tabs && tabs[0];
    if (!tab || !tab.id) return { sampleUrl: "", discoveredHosts: [] };
    try {
      return await chrome.tabs.sendMessage(tab.id, { type: "bcp-get-page-sample" });
    } catch (_) {
      return { sampleUrl: "", discoveredHosts: [] };
    }
  }

  function cleanInt(id, fallback, min, max) {
    const parsed = Number($(id).value);
    const value = Number.isFinite(parsed) ? Math.round(parsed) : fallback;
    const clamped = Math.min(max, Math.max(min, value));
    $(id).value = String(clamped);
    return clamped;
  }

  function cleanNumber(id, fallback, min, max) {
    const parsed = Number($(id).value);
    const value = Number.isFinite(parsed) ? parsed : fallback;
    const clamped = Math.min(max, Math.max(min, value));
    $(id).value = String(clamped);
    return clamped;
  }

  function formatLatency(ms) {
    if (ms > 999) return ">999 ms";
    return `${String(Math.max(0, Math.round(ms))).padStart(3, "0")} ms`;
  }

  function formatSpeed(mbps) {
    return `${mbps.toFixed(2)} MB/s`;
  }

  function formatLatencyPair(result) {
    if (!result.confirmed) {
      return typeof result.latencyMs === "number" ? formatLatency(result.latencyMs) : "";
    }
    const first = typeof result.peakLatencyMs === "number" ? formatLatency(result.peakLatencyMs) : "?";
    const second = typeof result.confirmLatencyMs === "number" ? formatLatency(result.confirmLatencyMs) : "?";
    return `${first}/${second}`;
  }

  function resultText(result, suffix) {
    const latency = formatLatencyPair(result);
    const latencyText = latency ? ` | ${latency}` : "";

    if (result.ok && typeof result.mbps === "number") {
      const stable = result.confirmed ? " stable" : "";
      return `${formatSpeed(result.mbps)}${stable}${latencyText}${suffix}`;
    }

    if (result.confirmed && typeof result.peakMbps === "number") {
      return `${formatSpeed(result.peakMbps)} -> ${result.confirmStatus || "failed"}${latencyText}`;
    }

    return `${result.status || "failed"}${latencyText}`;
  }

  function currentProbeConfig() {
    return {
      probeLevel: $("probeLevel").value || "safe",
      sampleMb: cleanInt("sampleMb", 4, 1, 16),
      gapMs: cleanInt("gapMs", 1000, 0, 10000),
      retryEnabled: $("retryEnabled").checked,
      retryDelaySec: cleanNumber("retryDelaySec", 3.5, 0, 30),
      confirmTop: cleanInt("confirmTop", 5, 0, 10)
    };
  }

  async function runProbe() {
    $("runProbe").disabled = true;
    const sample = await getActiveSample();
    const config = currentProbeConfig();
    chrome.storage.local.set(config);
    chrome.runtime.sendMessage({
      type: "bcp-run-probe",
      level: config.probeLevel,
      sampleMb: config.sampleMb,
      gapMs: config.gapMs,
      retryEnabled: config.retryEnabled,
      retryDelaySec: config.retryDelaySec,
      confirmTop: config.confirmTop,
      sampleUrl: sample && sample.sampleUrl || "",
      discoveredHosts: sample && sample.discoveredHosts || []
    }, () => {
      $("runProbe").disabled = false;
      void chrome.runtime.lastError;
    });
  }

  fillHosts();
  renderSettings();

  $("enabled").addEventListener("change", () => setSetting({ enabled: $("enabled").checked }));
  $("mode").addEventListener("change", () => setSetting({ mode: $("mode").value }));
  $("host").addEventListener("change", () => setSetting({ selectedHost: $("host").value, mode: "manual" }));
  $("probeLevel").addEventListener("change", () => setSetting({ probeLevel: $("probeLevel").value }));
  $("sampleMb").addEventListener("change", () => {
    setSetting({ sampleMb: cleanInt("sampleMb", 4, 1, 16) });
  });
  $("gapMs").addEventListener("change", () => setSetting({ gapMs: cleanInt("gapMs", 1000, 0, 10000) }));
  $("retryEnabled").addEventListener("change", () => {
    $("retryDelaySec").disabled = !$("retryEnabled").checked;
    setSetting({ retryEnabled: $("retryEnabled").checked });
  });
  $("retryDelaySec").addEventListener("change", () => setSetting({ retryDelaySec: cleanNumber("retryDelaySec", 3.5, 0, 30) }));
  $("confirmTop").addEventListener("change", () => setSetting({ confirmTop: cleanInt("confirmTop", 5, 0, 10) }));
  $("autoProbeEnabled").addEventListener("change", () => setSetting({ autoProbeEnabled: $("autoProbeEnabled").checked }));
  $("autoIntervalMin").addEventListener("change", () => setSetting({ autoIntervalMin: cleanInt("autoIntervalMin", 60, 15, 720) }));
  $("autoLevel").addEventListener("change", () => setSetting({ autoLevel: $("autoLevel").value }));
  $("runProbe").addEventListener("click", runProbe);

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local") renderSettings();
  });
})();
