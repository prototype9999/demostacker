"use strict";
(() => {
  // src/capture/screenshot.js
  var BAND_DELAY_MS = 350;
  var MAX_BANDS = 20;
  var MAX_IMAGE_BYTES = 40 * 1024 * 1024;
  async function captureScreenshotStep(label) {
    const dpr = window.devicePixelRatio || 1;
    const viewportH = window.innerHeight;
    const viewportW = window.innerWidth;
    const docEl = document.scrollingElement || document.documentElement;
    const startY = docEl.scrollTop;
    const fullH = Math.max(docEl.scrollHeight, viewportH);
    const bandCount = Math.min(MAX_BANDS, Math.ceil(fullH / viewportH));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewportW * dpr);
    canvas.height = Math.round(Math.min(fullH, bandCount * viewportH) * dpr);
    const ctx = canvas.getContext("2d");
    let captured = 0;
    for (let i = 0; i < bandCount; i++) {
      const targetY = i === bandCount - 1 ? Math.max(0, fullH - viewportH) : i * viewportH;
      docEl.scrollTop = targetY;
      await raf();
      await delay(BAND_DELAY_MS);
      const dataUrl2 = await requestShot();
      if (!dataUrl2) break;
      const bmp = await loadImage(dataUrl2);
      ctx.drawImage(bmp, 0, Math.round(docEl.scrollTop * dpr));
      captured++;
    }
    docEl.scrollTop = startY;
    if (!captured) throw new Error("Screenshot capture failed");
    const dataUrl = canvas.toDataURL("image/png");
    if (dataUrl.length * 0.75 > MAX_IMAGE_BYTES) {
      throw new Error("Screenshot too large \u2014 try a smaller capture size.");
    }
    return {
      id: crypto.randomUUID(),
      label,
      dataUrl,
      width: canvas.width,
      height: canvas.height,
      capturedAt: (/* @__PURE__ */ new Date()).toISOString(),
      baseUrl: location.href
    };
  }
  function requestShot() {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: "CAPTURE_SCREENSHOT" }, (resp) => {
        if (chrome.runtime.lastError || !resp?.ok) resolve(null);
        else resolve(resp.dataUrl);
      });
    });
  }
  function raf() {
    return new Promise((r) => requestAnimationFrame(() => r()));
  }
  function delay(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  // src/upload.js
  var CHUNK = 24 * 1024 * 1024;
  var UPLOAD_TIMEOUT_MS = 12e4;
  function uploadStep(step) {
    return new Promise((resolve) => {
      let settled = false;
      const finish = (res) => {
        if (settled) return;
        settled = true;
        clearTimeout(guard);
        try {
          port.disconnect();
        } catch {
        }
        resolve(res);
      };
      const guard = setTimeout(() => finish({ ok: false, error: "Upload timed out" }), UPLOAD_TIMEOUT_MS);
      let port;
      try {
        port = chrome.runtime.connect({ name: "upload-step" });
      } catch (e) {
        finish({ ok: false, error: e.message });
        return;
      }
      port.onMessage.addListener((msg) => {
        if (msg && msg.kind === "result") finish({ ok: !!msg.ok, error: msg.error });
      });
      port.onDisconnect.addListener(() => {
        finish({ ok: false, error: chrome.runtime.lastError?.message || "Upload connection closed" });
      });
      const { dataUrl, ...meta } = step;
      const total = Math.ceil(dataUrl.length / CHUNK);
      try {
        port.postMessage({ kind: "meta", step: meta, total });
        for (let i = 0, n = 0; i < dataUrl.length; i += CHUNK, n++) {
          port.postMessage({ kind: "chunk", index: n, data: dataUrl.slice(i, i + CHUNK) });
        }
        port.postMessage({ kind: "end" });
      } catch (e) {
        finish({ ok: false, error: e.message });
      }
    });
  }

  // src/recorder-bar.js
  var HOST_ID = "replica-recorder-bar-host";
  var host = null;
  function initRecorderBar() {
    chrome.storage.local.get(["recording"], (d) => {
      if (d.recording) mountBar();
    });
    chrome.storage.onChanged.addListener((changes) => {
      if (changes.recording) {
        if (changes.recording.newValue) mountBar();
        else unmountBar();
      }
      if (changes.sessionScreens && host) refreshCount();
    });
  }
  function unmountBar() {
    if (host) {
      host.remove();
      host = null;
    }
  }
  function mountBar() {
    if (host) return;
    const existing = document.getElementById(HOST_ID);
    if (existing) {
      host = existing;
      refreshCount();
      return;
    }
    host = document.createElement("div");
    host.id = HOST_ID;
    host.style.cssText = "position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:2147483647;";
    const shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = `
    <style>
      .bar { display:flex; align-items:center; gap:12px; font-family:system-ui,sans-serif;
             background:#141B29; color:#fff; padding:9px 12px 9px 14px; border-radius:999px;
             box-shadow:0 18px 44px -14px rgba(0,0,0,.6); font-size:13px; }
      .rec { display:flex; align-items:center; gap:7px; font-weight:700; }
      .dot { width:9px; height:9px; border-radius:999px; background:#FA7A05; animation:pulse 1.4s infinite; }
      @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:.3} }
      .count { background:rgba(255,255,255,.14); border-radius:999px; padding:2px 9px; font-weight:700; font-variant-numeric:tabular-nums; }
      .sep { width:1px; height:20px; background:rgba(255,255,255,.18); }
      button { font-family:inherit; font-size:13px; font-weight:700; border:none; border-radius:999px;
               padding:8px 14px; cursor:pointer; }
      .cap { background:#FA7A05; color:#fff; }
      .cap:disabled { opacity:.6; cursor:default; }
      .stop { background:rgba(255,255,255,.12); color:#fff; }
      .status { font-size:11px; color:rgba(255,255,255,.7); min-width:64px; }
    </style>
    <div class="bar">
      <span class="rec"><span class="dot"></span>REC</span>
      <span class="count" id="count">0</span>
      <span class="status" id="status"></span>
      <span class="sep"></span>
      <button class="cap" id="cap">Capture screen</button>
      <button class="stop" id="stop">Stop &amp; review</button>
    </div>`;
    document.documentElement.appendChild(host);
    const $ = (id) => shadow.getElementById(id);
    const setStatus = (s) => {
      $("status").textContent = s;
    };
    $("cap").addEventListener("click", async () => {
      $("cap").disabled = true;
      setStatus("Capturing\u2026");
      try {
        const step = await captureScreenshotStep(document.title || location.hostname || "Screen");
        setStatus("Uploading\u2026");
        const res = await uploadStep(step);
        $("cap").disabled = false;
        if (res.ok) {
          setStatus("Captured \u2713");
          refreshCount();
        } else setStatus(res.error || "Failed");
      } catch (e) {
        $("cap").disabled = false;
        setStatus(e.message);
      }
    });
    $("stop").addEventListener("click", () => {
      chrome.storage.local.set({ recording: false });
      chrome.storage.local.get(["appUrl", "activeDemoId"], (d) => {
        if (d.appUrl && d.activeDemoId) {
          window.open(`${d.appUrl.replace(/\/$/, "")}/studio/edit/?id=${d.activeDemoId}`, "_blank");
        }
      });
    });
    refreshCount();
  }
  function refreshCount() {
    if (!host) return;
    chrome.storage.local.get(["sessionScreens"], (d) => {
      const el = host.shadowRoot && host.shadowRoot.getElementById("count");
      if (el) el.textContent = String((d.sessionScreens || []).length);
    });
  }

  // src/content-entry.js
  if (window.__demostackerContentLoaded) {
    initRecorderBar();
  } else {
    window.__demostackerContentLoaded = true;
    initContentScript();
  }
  function initContentScript() {
    function announceExtId() {
      window.postMessage({ source: "demostacker-extension", type: "EXT_ID", extId: chrome.runtime.id }, location.origin);
    }
    window.addEventListener("message", (e) => {
      if (e.source === window && e.data?.source === "demostacker-app" && e.data.type === "EXT_WHO") announceExtId();
    });
    announceExtId();
    initRecorderBar();
    chrome.runtime.onMessage.addListener((msg, sender, respond) => {
      if (msg.type === "CAPTURE_SCREEN") {
        captureScreenshotStep(msg.label).then((step) => uploadStep(step)).then((result) => respond(result)).catch((e) => respond({ ok: false, error: e.message }));
        return true;
      }
      return void 0;
    });
  }
})();
