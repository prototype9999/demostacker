"use strict";
(() => {
  // src/capture/net.js
  var FETCH_TIMEOUT_MS = 8e3;
  var ASSET_TIMEOUT_MS = 5e3;
  function createBudget({ deadlineMs = 2e4, maxFailures = 400 } = {}) {
    const ctrl = new AbortController();
    const deadline = Date.now() + deadlineMs;
    let failures = 0;
    const budget = {
      cache: /* @__PURE__ */ new Map(),
      blown: false,
      get signal() {
        return ctrl.signal;
      },
      trip() {
        if (budget.blown) return;
        budget.blown = true;
        try {
          ctrl.abort();
        } catch {
        }
      },
      /** True once the deadline passed or too many fetches failed. Trips the budget. */
      expired() {
        if (!budget.blown && (Date.now() > deadline || failures >= maxFailures)) budget.trip();
        return budget.blown;
      },
      noteFailure() {
        if (++failures >= maxFailures) budget.trip();
      }
    };
    return budget;
  }
  async function pooled(items, limit, worker) {
    const queue = items.slice();
    const n = Math.max(1, Math.min(limit, queue.length));
    const runners = Array.from({ length: n }, async () => {
      while (queue.length) await worker(queue.shift());
    });
    await Promise.all(runners);
  }
  async function fetchWithFallback(url, budget) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
    const link = budget && linkAbort(budget.signal, ctrl);
    try {
      const r = await fetch(url, { signal: ctrl.signal });
      if (r.ok) return await r.text();
      throw new Error(`HTTP ${r.status}`);
    } catch {
      return new Promise((resolve, reject) => {
        const bridgeTimer = setTimeout(
          () => reject(new Error("Background fetch timed out")),
          FETCH_TIMEOUT_MS
        );
        chrome.runtime.sendMessage({ type: "FETCH_URL", url }, (resp) => {
          clearTimeout(bridgeTimer);
          if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
          else if (resp?.ok) resolve(resp.text);
          else reject(new Error(resp?.error || "Background fetch failed"));
        });
      });
    } finally {
      clearTimeout(t);
      if (link) link();
    }
  }
  function inlineAsset(url, budget, maxKB = Infinity) {
    if (budget.expired()) return Promise.resolve(null);
    const cached = budget.cache.get(url);
    if (cached) return cached;
    const p = urlToDataUri(url, maxKB, budget.signal).catch(() => {
      budget.noteFailure();
      return null;
    });
    budget.cache.set(url, p);
    return p;
  }
  async function urlToDataUri(url, maxKB = Infinity, signal) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ASSET_TIMEOUT_MS);
    const link = signal && linkAbort(signal, ctrl);
    let sameOrigin = false;
    try {
      sameOrigin = new URL(url, location.href).origin === location.origin;
    } catch {
    }
    let r;
    try {
      r = await fetch(url, { signal: ctrl.signal, credentials: sameOrigin ? "include" : "omit" });
    } finally {
      clearTimeout(t);
      if (link) link();
    }
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const blob = await r.blob();
    if (blob.size > maxKB * 1024) throw new Error("Too large");
    return blobToDataUri(blob);
  }
  function blobToDataUri(blob) {
    return new Promise((res, rej) => {
      const reader = new FileReader();
      reader.onload = () => res(reader.result);
      reader.onerror = rej;
      reader.readAsDataURL(blob);
    });
  }
  function linkAbort(parent, child) {
    if (parent.aborted) {
      child.abort();
      return null;
    }
    const onAbort = () => child.abort();
    parent.addEventListener("abort", onAbort, { once: true });
    return () => parent.removeEventListener("abort", onAbort);
  }

  // src/capture/css-inliner.js
  var CONCURRENCY = 6;
  async function inlineAllCSS(clone, budget) {
    const rawBlocks = [];
    for (const link of Array.from(clone.querySelectorAll('link[rel="stylesheet"]'))) {
      if (!link.href) {
        continue;
      }
      if (!budget.expired()) {
        try {
          rawBlocks.push({ css: await fetchWithFallback(link.href, budget), baseUrl: link.href });
        } catch (e) {
          console.warn(`[replica] Stylesheet failed: ${link.href}`, e.message);
        }
      }
      link.remove();
    }
    for (const tag of Array.from(clone.querySelectorAll("style"))) {
      rawBlocks.push({ css: tag.textContent, baseUrl: document.baseURI || location.href });
      tag.remove();
    }
    const processedBlocks = await Promise.all(
      rawBlocks.map(({ css, baseUrl }) => processUrlRefs(css, baseUrl, budget))
    );
    const pseudoCSS = extractPseudoElements();
    const style = document.createElement("style");
    style.id = "replica-captured-styles";
    style.textContent = processedBlocks.join("\n\n") + "\n\n" + pseudoCSS;
    clone.querySelector("head")?.prepend(style);
  }
  async function processUrlRefs(css, baseUrl, budget) {
    const URL_REGEX = /url\(['"]?([^'")]+)['"]?\)/g;
    const hits = [];
    let match;
    while ((match = URL_REGEX.exec(css)) !== null) {
      const raw = match[1].trim();
      if (raw.startsWith("data:")) continue;
      if (raw.startsWith("#") || raw.startsWith("%23")) continue;
      try {
        const resolved = new URL(raw, baseUrl);
        resolved.hash = "";
        hits.push({ original: match[0], url: resolved.href });
      } catch {
      }
    }
    const replacements = [];
    let failures = 0;
    await pooled(hits, CONCURRENCY, async ({ original, url }) => {
      const dataUri = await inlineAsset(url, budget);
      if (dataUri) replacements.push([original, `url('${dataUri}')`]);
      else failures++;
    });
    for (const [original, next] of replacements) css = css.replace(original, next);
    if (failures) {
      console.debug(`[replica] ${failures} url() asset(s) could not be inlined`);
    }
    return css;
  }
  function extractPseudoElements() {
    const rules = [];
    let n = 0;
    const all = document.querySelectorAll("*");
    const targets = all.length > 500 ? document.querySelectorAll(":is([class], [id])") : all;
    targets.forEach((el) => {
      for (const pseudo of ["::before", "::after"]) {
        const cs = getComputedStyle(el, pseudo);
        if (!cs.content || cs.content === "none" || cs.content === '""') continue;
        const id = `r-${n++}`;
        el.setAttribute("data-replica-id", id);
        const props = [
          "content",
          "display",
          "position",
          "width",
          "height",
          "background",
          "background-color",
          "color",
          "font-size",
          "font-family",
          "font-weight",
          "border",
          "padding",
          "margin",
          "top",
          "right",
          "bottom",
          "left",
          "transform",
          "opacity",
          "z-index"
        ];
        const decl = props.map((p) => `${p}: ${cs.getPropertyValue(p)}`).filter((d) => !d.endsWith(": ")).join("; ");
        rules.push(`[data-replica-id="${id}"]${pseudo} { ${decl} }`);
      }
    });
    return rules.join("\n");
  }

  // src/capture/asset-inliner.js
  var MAX_KB = 5e3;
  var CONCURRENCY2 = 6;
  var PLACEHOLDER = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
  async function inlineAllAssets(clone, budget) {
    await Promise.all([inlineImages(clone, budget), inlineSvgImages(clone, budget)]);
    await inlineCanvas(clone);
  }
  async function inlineImages(clone, budget) {
    const liveImgs = Array.from(document.querySelectorAll("img"));
    const clonedImgs = Array.from(clone.querySelectorAll("img"));
    const jobs = [];
    clonedImgs.forEach((img, i) => {
      if (!img.getAttribute("src") || img.src.startsWith("data:")) return;
      jobs.push({ img, live: liveImgs[i] });
    });
    await pooled(jobs, CONCURRENCY2, async ({ img, live }) => {
      const drawn = drawImageToDataUri(live);
      if (drawn) {
        img.src = drawn;
        return;
      }
      const dataUri = await inlineAsset(img.src, budget, MAX_KB);
      if (dataUri) {
        img.src = dataUri;
      } else {
        img.src = PLACEHOLDER;
        img.setAttribute("data-replica-failed", "true");
      }
    });
  }
  function drawImageToDataUri(live) {
    if (!live || !live.complete || !live.naturalWidth) return null;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = live.naturalWidth;
      canvas.height = live.naturalHeight;
      canvas.getContext("2d").drawImage(live, 0, 0);
      return canvas.toDataURL("image/png");
    } catch {
      return null;
    }
  }
  async function inlineCanvas(clone) {
    const live = Array.from(document.querySelectorAll("canvas"));
    const cloned = Array.from(clone.querySelectorAll("canvas"));
    live.forEach((c, i) => {
      if (!cloned[i]) return;
      try {
        const img = document.createElement("img");
        img.src = c.toDataURL("image/png");
        img.width = c.width;
        img.height = c.height;
        cloned[i].replaceWith(img);
      } catch {
        console.warn("[replica] Canvas tainted \u2014 skipping");
      }
    });
  }
  async function inlineSvgImages(clone, budget) {
    const imgs = Array.from(clone.querySelectorAll("svg image")).filter((img) => {
      const href = img.getAttribute("href") || img.getAttribute("xlink:href");
      return href && !href.startsWith("data:");
    });
    await pooled(imgs, CONCURRENCY2, async (img) => {
      const href = img.getAttribute("href") || img.getAttribute("xlink:href");
      let url;
      try {
        url = new URL(href, location.href).href;
      } catch {
        return;
      }
      const dataUri = await inlineAsset(url, budget);
      if (dataUri) {
        img.setAttribute("href", dataUri);
        img.removeAttribute("xlink:href");
      }
    });
  }

  // src/capture/script-stripper.js
  function stripScripts(clone) {
    clone.querySelectorAll("script").forEach((el) => el.remove());
    clone.querySelectorAll('link[rel="manifest"]').forEach((el) => el.remove());
    clone.querySelectorAll('meta[http-equiv="refresh"]').forEach((el) => el.remove());
    clone.querySelectorAll("iframe").forEach((el) => el.remove());
    const events = [
      "onclick",
      "ondblclick",
      "onmouseover",
      "onmouseout",
      "onmousedown",
      "onmouseup",
      "onfocus",
      "onblur",
      "onchange",
      "onsubmit",
      "onreset",
      "onkeydown",
      "onkeyup",
      "onkeypress",
      "onload",
      "onerror",
      "onscroll"
    ];
    clone.querySelectorAll("*").forEach((el) => events.forEach((a) => el.removeAttribute(a)));
    clone.querySelectorAll("form").forEach((f) => {
      f.setAttribute("action", "#");
      f.setAttribute("method", "get");
      f.setAttribute("onsubmit", "return false");
    });
  }

  // src/capture/demo-runtime.js
  var RUNTIME_SRC = `(async function initReplicaRuntime() {
  let linkmap;
  try {
    linkmap = await fetch('./linkmap.json').then(r => r.json());
  } catch { return; } // static mode \u2014 no navigation

  const screenId = document.documentElement.getAttribute('data-replica-screen');
  const links = (linkmap[screenId]) || {};

  Object.entries(links).forEach(([selector, target]) => {
    document.querySelectorAll(selector).forEach(el => {
      el.style.cursor = 'pointer';
      el.setAttribute('data-replica-link', target);
      el.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        window.location.href = target + '.html';
      });
    });
  });

  // Hold Ctrl to highlight every wired element (handy during a live sales demo).
  const highlight = on => document.querySelectorAll('[data-replica-link]').forEach(el => {
    el.style.outline = on ? '2px solid #0066ff' : '';
    el.style.outlineOffset = on ? '2px' : '';
  });
  document.addEventListener('keydown', e => e.key === 'Control' && highlight(true));
  document.addEventListener('keyup',   e => e.key === 'Control' && highlight(false));
})();`;
  function injectDemoRuntime(clone) {
    const script = document.createElement("script");
    script.id = "replica-demo-runtime";
    script.textContent = RUNTIME_SRC;
    clone.querySelector("body")?.appendChild(script);
  }

  // src/capture/serialiser.js
  async function captureScreen(label) {
    await waitForIdle();
    const clone = document.documentElement.cloneNode(true);
    const budget = createBudget();
    await inlineAllCSS(clone, budget);
    await inlineAllAssets(clone, budget);
    stripScripts(clone);
    injectDemoRuntime(clone);
    const screenId = `screen-${Date.now()}`;
    clone.setAttribute("data-replica-screen", screenId);
    const html = "<!DOCTYPE html>\n" + clone.outerHTML;
    const bytes = new Blob([html]).size;
    if (bytes > MAX_SCREEN_BYTES) {
      throw new Error(
        `Screen too large (${Math.round(bytes / (1024 * 1024))} MB). Try a smaller viewport or capturing fewer panels at once.`
      );
    }
    return {
      id: screenId,
      label,
      html,
      capturedAt: (/* @__PURE__ */ new Date()).toISOString(),
      baseUrl: location.href,
      // True when the network budget tripped — the replica is likely missing
      // styling, so the caller may prefer a screenshot of this screen instead.
      budgetBlown: budget.blown
    };
  }
  var MAX_SCREEN_BYTES = 190 * 1024 * 1024;
  function waitForIdle() {
    return new Promise((resolve) => {
      if (document.readyState === "complete") {
        setTimeout(resolve, 500);
      } else {
        window.addEventListener("load", () => setTimeout(resolve, 500));
      }
    });
  }

  // src/capture/screenshot.js
  var BAND_DELAY_MS = 350;
  var MAX_BANDS = 20;
  var JPEG_QUALITY = 0.85;
  async function captureScreenshotScreen(label) {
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
      const dataUrl = await requestShot();
      if (!dataUrl) break;
      const bmp = await loadImage(dataUrl);
      ctx.drawImage(bmp, 0, Math.round(docEl.scrollTop * dpr));
      captured++;
    }
    docEl.scrollTop = startY;
    if (!captured) throw new Error("Screenshot capture failed");
    const img = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
    const html = buildScreenshotHtml(img);
    const bytes = new Blob([html]).size;
    if (bytes > MAX_SCREEN_BYTES) {
      throw new Error(`Screenshot too large (${Math.round(bytes / (1024 * 1024))} MB).`);
    }
    return {
      id: `screen-${Date.now()}`,
      label,
      html,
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
  function buildScreenshotHtml(dataUrl) {
    return `<!DOCTYPE html>
<html lang="en" data-replica-kind="screenshot"><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:#fff}img{display:block;width:100%;height:auto}</style></head><body><img src="${dataUrl}" alt="Captured screen"></body></html>`;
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

  // src/capture/fallback.js
  async function captureScreenWithFallback(label) {
    try {
      const screen = await captureScreen(label);
      if (!screen.budgetBlown) return { screen, mode: "replica" };
      try {
        return { screen: await captureScreenshotScreen(label), mode: "screenshot" };
      } catch {
        return { screen, mode: "replica" };
      }
    } catch {
      return { screen: await captureScreenshotScreen(label), mode: "screenshot" };
    }
  }

  // src/upload.js
  var CHUNK = 24 * 1024 * 1024;
  var UPLOAD_TIMEOUT_MS = 12e4;
  function uploadScreen(screen) {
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
        port = chrome.runtime.connect({ name: "upload-screen" });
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
      const { html, ...meta } = screen;
      const total = Math.ceil(html.length / CHUNK);
      try {
        port.postMessage({ kind: "meta", screen: meta, total });
        for (let i = 0, n = 0; i < html.length; i += CHUNK, n++) {
          port.postMessage({ kind: "chunk", index: n, data: html.slice(i, i + CHUNK) });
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
        const { screen, mode } = await captureScreenWithFallback(document.title || location.hostname || "Screen");
        setStatus("Uploading\u2026");
        const res = await uploadScreen(screen);
        $("cap").disabled = false;
        if (res.ok) {
          setStatus(mode === "screenshot" ? "Captured (image) \u2713" : "Captured \u2713");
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

  // src/capture/live-capture.js
  var ORIGIN = () => location.origin;
  function startLiveRecording() {
    window.postMessage({ source: "ds-rec-ctl", cmd: "start" }, ORIGIN());
  }
  function stopLiveRecording() {
    window.postMessage({ source: "ds-rec-ctl", cmd: "stop" }, ORIGIN());
  }
  async function harvestLive() {
    let entryHtml = "";
    try {
      const r = await fetch(location.href, { credentials: "include" });
      if (r.ok) entryHtml = await r.text();
    } catch {
    }
    if (!entryHtml) entryHtml = "<!DOCTYPE html>\n" + document.documentElement.outerHTML;
    const { log: liveLog, base } = await harvestRecorderLog();
    const have = new Set(liveLog.map((e) => e.method.toUpperCase() + " " + stripHash(e.url)));
    const resourceLog = await captureSubresources(have);
    return { entryHtml, log: liveLog.concat(resourceLog), baseUrl: base };
  }
  function harvestRecorderLog() {
    return new Promise((resolve) => {
      const id = Math.random().toString(36).slice(2);
      const onMsg = (e) => {
        if (e.source === window && e.data?.source === "ds-rec-dump" && e.data.id === id) {
          window.removeEventListener("message", onMsg);
          resolve({ log: e.data.log || [], base: e.data.base || location.href });
        }
      };
      window.addEventListener("message", onMsg);
      window.postMessage({ source: "ds-rec-ctl", cmd: "harvest", id }, ORIGIN());
      setTimeout(() => {
        window.removeEventListener("message", onMsg);
        resolve({ log: [], base: location.href });
      }, 5e3);
    });
  }
  async function captureSubresources(have) {
    const MAX_TOTAL = 60 * 1024 * 1024;
    const MAX_ONE = 15 * 1024 * 1024;
    const CONCURRENCY3 = 8;
    const urls = /* @__PURE__ */ new Set();
    try {
      performance.getEntriesByType("resource").forEach((e) => urls.add(e.name));
    } catch {
    }
    document.querySelectorAll("script[src]").forEach((s) => s.src && urls.add(s.src));
    document.querySelectorAll('link[rel="stylesheet"][href]').forEach((l) => l.href && urls.add(l.href));
    document.querySelectorAll("img[src]").forEach((i2) => i2.src && urls.add(i2.src));
    const origin = location.origin;
    const targets = Array.from(urls).filter((u) => {
      if (!u || u.startsWith("data:") || u.startsWith("blob:")) return false;
      if (have.has("GET " + stripHash(u))) return false;
      try {
        return new URL(u).origin === origin;
      } catch {
        return false;
      }
    });
    const out = [];
    let total = 0;
    let i = 0;
    async function worker() {
      while (i < targets.length && total < MAX_TOTAL) {
        const u = targets[i++];
        try {
          const r = await fetch(u, { credentials: "include" });
          if (!r.ok) continue;
          const ct = r.headers.get("content-type") || "";
          if (/text|json|javascript|ecmascript|xml|css|svg|html/i.test(ct)) {
            const t = await r.text();
            total += t.length;
            out.push({ method: "GET", url: abs(u), status: r.status, ct, body: t, enc: "text" });
          } else {
            const b = await r.blob();
            if (b.size > MAX_ONE) continue;
            total += b.size;
            out.push({ method: "GET", url: abs(u), status: r.status, ct, body: await blobToB64(b), enc: "b64" });
          }
        } catch {
        }
      }
    }
    await Promise.all(Array.from({ length: CONCURRENCY3 }, worker));
    return out;
  }
  function stripHash(u) {
    const i = u.indexOf("#");
    return i === -1 ? u : u.slice(0, i);
  }
  function abs(u) {
    try {
      return stripHash(new URL(u, location.href).href);
    } catch {
      return stripHash(u);
    }
  }
  function blobToB64(blob) {
    return blob.arrayBuffer().then((buf) => {
      const bytes = new Uint8Array(buf);
      let bin = "";
      const CH = 32768;
      for (let i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
      return btoa(bin);
    });
  }

  // src/live-upload.js
  var CHUNK2 = 24 * 1024 * 1024;
  var UPLOAD_TIMEOUT_MS2 = 18e4;
  function uploadLive(capture) {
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
      const guard = setTimeout(() => finish({ ok: false, error: "Upload timed out" }), UPLOAD_TIMEOUT_MS2);
      let port;
      try {
        port = chrome.runtime.connect({ name: "upload-live" });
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
      const entry = capture.entryHtml || "";
      const logStr = JSON.stringify(capture.log || []);
      const totalEntry = Math.ceil(entry.length / CHUNK2);
      const totalLog = Math.ceil(logStr.length / CHUNK2);
      try {
        port.postMessage({ kind: "meta", baseUrl: capture.baseUrl, totalEntry, totalLog });
        for (let i = 0, n = 0; i < entry.length; i += CHUNK2, n++) {
          port.postMessage({ kind: "entry", index: n, data: entry.slice(i, i + CHUNK2) });
        }
        for (let i = 0, n = 0; i < logStr.length; i += CHUNK2, n++) {
          port.postMessage({ kind: "log", index: n, data: logStr.slice(i, i + CHUNK2) });
        }
        port.postMessage({ kind: "end" });
      } catch (e) {
        finish({ ok: false, error: e.message });
      }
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
    chrome.storage.local.get(["liveRecording"], (d) => {
      if (d.liveRecording) startLiveRecording();
    });
    chrome.runtime.onMessage.addListener((msg, sender, respond) => {
      if (msg.type === "CAPTURE_SCREEN") {
        captureScreenWithFallback(msg.label).then(({ screen }) => uploadScreen(screen)).then((result) => respond(result)).catch((e) => respond({ ok: false, error: e.message }));
        return true;
      }
      if (msg.type === "LIVE_START") {
        startLiveRecording();
        respond({ ok: true });
        return true;
      }
      if (msg.type === "LIVE_FINISH") {
        stopLiveRecording();
        const settle = (result) => {
          const status = result.ok ? "Live environment captured \u2713" : `Live capture failed: ${result.error || "error"}`;
          chrome.storage.local.set({ liveRecording: false, lastLiveStatus: status });
          try {
            respond(result);
          } catch {
          }
        };
        harvestLive().then((capture) => uploadLive(capture)).then(settle).catch((e) => settle({ ok: false, error: e.message }));
        return true;
      }
      return void 0;
    });
  }
})();
