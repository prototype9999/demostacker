"use strict";
(() => {
  // src/capture/net.js
  var FETCH_TIMEOUT_MS = 8e3;
  async function fetchWithFallback(url) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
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
    }
  }
  async function urlToDataUri(url, maxKB = Infinity) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 5e3);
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
    }
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const blob = await r.blob();
    if (blob.size > maxKB * 1024) throw new Error("Too large");
    return new Promise((res, rej) => {
      const reader = new FileReader();
      reader.onload = () => res(reader.result);
      reader.onerror = rej;
      reader.readAsDataURL(blob);
    });
  }

  // src/capture/css-inliner.js
  async function inlineAllCSS(clone) {
    const rawBlocks = [];
    for (const link of Array.from(clone.querySelectorAll('link[rel="stylesheet"]'))) {
      if (!link.href) continue;
      try {
        rawBlocks.push({ css: await fetchWithFallback(link.href), baseUrl: link.href });
      } catch (e) {
        console.warn(`[replica] Stylesheet failed: ${link.href}`, e.message);
      }
      link.remove();
    }
    for (const tag of Array.from(clone.querySelectorAll("style"))) {
      rawBlocks.push({ css: tag.textContent, baseUrl: location.href });
      tag.remove();
    }
    const processedBlocks = await Promise.all(
      rawBlocks.map(({ css, baseUrl }) => processUrlRefs(css, baseUrl))
    );
    const pseudoCSS = extractPseudoElements();
    const style = document.createElement("style");
    style.id = "replica-captured-styles";
    style.textContent = processedBlocks.join("\n\n") + "\n\n" + pseudoCSS;
    clone.querySelector("head")?.prepend(style);
  }
  async function processUrlRefs(css, baseUrl) {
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
    const failures = [];
    for (const { original, url } of hits) {
      try {
        css = css.replace(original, `url('${await urlToDataUri(url)}')`);
      } catch {
        failures.push(url);
      }
    }
    if (failures.length) {
      console.debug(`[replica] ${failures.length} url() asset(s) could not be inlined`, failures);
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
  var PLACEHOLDER = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
  async function inlineAllAssets(clone) {
    await Promise.all([inlineImages(clone), inlineSvgImages(clone)]);
    await inlineCanvas(clone);
  }
  async function inlineImages(clone) {
    for (const img of Array.from(clone.querySelectorAll("img[src]"))) {
      if (img.src.startsWith("data:")) continue;
      try {
        img.src = await urlToDataUri(img.src, MAX_KB);
      } catch {
        img.src = PLACEHOLDER;
        img.setAttribute("data-replica-failed", "true");
      }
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
  async function inlineSvgImages(clone) {
    for (const img of Array.from(clone.querySelectorAll("svg image"))) {
      const href = img.getAttribute("href") || img.getAttribute("xlink:href");
      if (!href || href.startsWith("data:")) continue;
      try {
        img.setAttribute("href", await urlToDataUri(new URL(href, location.href).href));
        img.removeAttribute("xlink:href");
      } catch {
        console.warn(`[replica] SVG image failed: ${href}`);
      }
    }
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
    await inlineAllCSS(clone);
    await inlineAllAssets(clone);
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
      baseUrl: location.href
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
        const screen = await captureScreen(document.title || location.hostname || "Screen");
        setStatus("Uploading\u2026");
        const res = await uploadScreen(screen);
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
        captureScreen(msg.label).then((screen) => uploadScreen(screen)).then((result) => respond(result)).catch((e) => respond({ ok: false, error: e.message }));
        return true;
      }
      return void 0;
    });
  }
})();
