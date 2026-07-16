"use strict";
(() => {
  // src/capture/screenshot.js
  var BAND_DELAY_MS = 350;
  var MAX_BANDS = 20;
  var MAX_IMAGE_BYTES = 40 * 1024 * 1024;
  async function captureScreenshotStep(label, onProgress) {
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
      if (onProgress) onProgress(captured, bandCount);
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

  // src/capture/sandbox-serializer.js
  var MAX_ASSET_BYTES = 3 * 1024 * 1024;
  var MAX_TOTAL_INLINE_BYTES = 80 * 1024 * 1024;
  async function serializeSandbox(doc, opts) {
    const options = opts || {};
    const runtimeScript = options.runtimeScript || "";
    const baseHref = doc.baseURI || doc.location && doc.location.href || "";
    const warnings = collectCaptureWarnings(doc);
    const ctx = {
      maxAsset: options.maxAssetBytes || MAX_ASSET_BYTES,
      budget: options.maxTotalBytes || MAX_TOTAL_INLINE_BYTES,
      outBytes: 0,
      // projected bytes added to the output by inlined data URIs
      stats: { inlined: 0, skippedLarge: 0, failed: 0 },
      onProgress: options.onProgress,
      done: 0,
      estTotal: 1
    };
    const rawFetch = options.fetchAsset || defaultFetchAsset;
    ctx.fetchAsset = async (url) => {
      const r = await rawFetch(url);
      ctx.done++;
      if (ctx.onProgress) ctx.onProgress(ctx.done, ctx.estTotal);
      return r;
    };
    const recoveredStyleCss = Array.from(doc.querySelectorAll("style")).map((el) => {
      if (el.textContent && el.textContent.trim()) return null;
      try {
        const rules = el.sheet && el.sheet.cssRules;
        if (rules && rules.length) return Array.from(rules).map((r) => r.cssText).join("\n");
      } catch {
      }
      return null;
    });
    const adoptedCss = readAdoptedCss(doc);
    const root = doc.documentElement.cloneNode(true);
    const cloneStyles = Array.from(root.querySelectorAll("style"));
    recoveredStyleCss.forEach((css, i) => {
      if (css != null && cloneStyles[i]) cloneStyles[i].textContent = css;
    });
    if (adoptedCss) {
      const st = doc.createElement("style");
      st.setAttribute("data-sandbox-adopted", "1");
      st.textContent = adoptedCss;
      const head = root.querySelector("head") || root;
      head.appendChild(st);
    }
    ctx.estTotal = root.querySelectorAll('link[rel~="stylesheet"][href]').length + root.querySelectorAll("img[src]").length + root.querySelectorAll("image").length + root.querySelectorAll('[style*="url("]').length || 1;
    root.querySelectorAll("script").forEach((n) => n.remove());
    root.querySelectorAll("meta[http-equiv]").forEach((m) => {
      const v = (m.getAttribute("http-equiv") || "").toLowerCase();
      if (v === "content-security-policy" || v === "x-content-security-policy") m.remove();
    });
    root.querySelectorAll("base").forEach((b) => b.remove());
    const links = Array.from(root.querySelectorAll('link[rel~="stylesheet"][href]'));
    for (const link of links) {
      const href = absUrl(link.getAttribute("href"), baseHref);
      const asset = href ? await ctx.fetchAsset(href) : { ok: false };
      const style = doc.createElement("style");
      if (asset.ok && typeof asset.text === "string") {
        style.textContent = await inlineCssUrls(asset.text, href, ctx, /* @__PURE__ */ new Set());
      } else {
        ctx.stats.failed++;
        style.textContent = `/* sandbox: failed to inline ${href} */`;
      }
      const media = link.getAttribute("media");
      if (media) style.setAttribute("media", media);
      link.replaceWith(style);
    }
    root.querySelectorAll("link").forEach((l) => l.remove());
    for (const style of Array.from(root.querySelectorAll("style"))) {
      if (style.textContent && /url\(/i.test(style.textContent)) {
        style.textContent = await inlineCssUrls(style.textContent, baseHref, ctx, /* @__PURE__ */ new Set());
      }
    }
    for (const img of Array.from(root.querySelectorAll("img"))) {
      const src = img.getAttribute("src");
      if (src && !src.startsWith("data:")) {
        const dataUri = await assetToDataUri(absUrl(src, baseHref), ctx);
        if (dataUri) img.setAttribute("src", dataUri);
      }
      if (img.hasAttribute("srcset")) img.removeAttribute("srcset");
      img.removeAttribute("loading");
    }
    for (const im of Array.from(root.querySelectorAll("image"))) {
      const href = im.getAttribute("href") || im.getAttribute("xlink:href");
      if (href && !href.startsWith("data:")) {
        const dataUri = await assetToDataUri(absUrl(href, baseHref), ctx);
        if (dataUri) {
          im.setAttribute("href", dataUri);
          im.removeAttribute("xlink:href");
        }
      }
    }
    for (const el of Array.from(root.querySelectorAll('[style*="url("]'))) {
      const css = el.getAttribute("style");
      el.setAttribute("style", await inlineCssUrls(css, baseHref, ctx, /* @__PURE__ */ new Set()));
    }
    if (runtimeScript) {
      const s = doc.createElement("script");
      s.setAttribute("data-sandbox-runtime", "1");
      s.textContent = runtimeScript;
      const body = root.querySelector("body") || root;
      body.appendChild(s);
    }
    if (ctx.stats.failed >= 3) {
      warnings.push(
        `${ctx.stats.failed} styling files couldn't be loaded (blocked by the site or network), so the clone may look different from the live page.`
      );
    }
    const html = "<!DOCTYPE html>\n" + root.outerHTML;
    return { html, bytes: utf8Bytes(html), stats: ctx.stats, warnings };
  }
  function collectCaptureWarnings(doc) {
    const warnings = [];
    try {
      const canvases = Array.from(doc.querySelectorAll("canvas")).filter((c) => {
        if (typeof c.getClientRects === "function" && c.getClientRects().length === 0) return false;
        const w = c.width || c.clientWidth || 0;
        const h = c.height || c.clientHeight || 0;
        return w >= 64 && h >= 48;
      });
      if (canvases.length) {
        const n = canvases.length;
        warnings.push(
          `This page draws ${n === 1 ? "a chart or graphic" : `${n} charts or graphics`} as live pixels on a canvas. Sandbox capture copies the page's structure, not canvas pixels, so ${n === 1 ? "it" : "they"} may appear blank in the clone.`
        );
      }
      const origin = safeOrigin(baseUri(doc));
      const foreign = Array.from(doc.querySelectorAll("iframe[src]")).filter((f) => {
        if (typeof f.getClientRects === "function" && f.getClientRects().length === 0) return false;
        const o = safeOrigin(f.getAttribute("src"), baseUri(doc));
        return origin && o && o !== origin;
      });
      if (foreign.length) {
        warnings.push(
          "Part of this page is embedded from another site (an iframe). That content lives outside the page and can't be captured, so it may be missing from the clone."
        );
      }
    } catch {
    }
    return warnings;
  }
  function baseUri(doc) {
    return doc.baseURI || doc.location && doc.location.href || "";
  }
  function safeOrigin(url, base) {
    if (!url) return null;
    try {
      return new URL(url, base || void 0).origin;
    } catch {
      return null;
    }
  }
  async function inlineCssUrls(cssText, baseUrl, ctx, seen) {
    let css = cssText;
    if (css.length > ctx.budget) return css;
    const imports = matchAll(css, /@import\s+(?:url\(\s*)?["']?([^"')]+)["']?\s*\)?[^;]*;/gi);
    for (const m of imports) {
      const importUrl = absUrl(m[1], baseUrl);
      let replacement = "";
      if (importUrl && !seen.has(importUrl)) {
        seen.add(importUrl);
        const asset = await ctx.fetchAsset(importUrl);
        if (asset.ok && typeof asset.text === "string") {
          replacement = await inlineCssUrls(asset.text, importUrl, ctx, seen);
        } else {
          ctx.stats.failed++;
        }
      }
      css = css.replace(m[0], replacement);
    }
    const urls = matchAll(css, /url\(\s*(["']?)([^"')]+)\1\s*\)/gi);
    const unique = /* @__PURE__ */ new Map();
    for (const m of urls) {
      const raw = m[2].trim();
      if (!raw || raw.startsWith("data:") || raw.startsWith("#")) continue;
      if (!unique.has(raw)) unique.set(raw, null);
    }
    for (const raw of unique.keys()) {
      const dataUri = await assetToDataUri(
        absUrl(raw, baseUrl),
        ctx,
        /*chargeBudget=*/
        false
      );
      if (!dataUri) continue;
      const occurrences = css.split(raw).length - 1;
      const projected = dataUri.length * Math.max(1, occurrences);
      if (ctx.outBytes + projected > ctx.budget) {
        ctx.stats.skippedLarge++;
        continue;
      }
      ctx.outBytes += projected;
      unique.set(raw, dataUri);
    }
    css = css.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/gi, (full, _q, raw) => {
      const data = unique.get(raw.trim());
      return data ? `url(${data})` : full;
    });
    return css;
  }
  async function assetToDataUri(url, ctx, chargeBudget) {
    if (!url) return null;
    const asset = await ctx.fetchAsset(url);
    if (!asset.ok || !asset.base64) {
      ctx.stats.failed++;
      return null;
    }
    const approxBytes = Math.floor(asset.base64.length * 0.75);
    if (approxBytes > ctx.maxAsset) {
      ctx.stats.skippedLarge++;
      return null;
    }
    const ct = asset.contentType || guessType(url);
    const dataUri = `data:${ct};base64,${asset.base64}`;
    if (chargeBudget !== false) {
      if (ctx.outBytes + dataUri.length > ctx.budget) {
        ctx.stats.skippedLarge++;
        return null;
      }
      ctx.outBytes += dataUri.length;
    }
    ctx.stats.inlined++;
    return dataUri;
  }
  function readAdoptedCss(doc) {
    try {
      const sheets = doc.adoptedStyleSheets || [];
      return Array.from(sheets).map((s) => {
        try {
          return Array.from(s.cssRules).map((r) => r.cssText).join("\n");
        } catch {
          return "";
        }
      }).filter(Boolean).join("\n");
    } catch {
      return "";
    }
  }
  function absUrl(url, base) {
    if (!url) return "";
    try {
      return new URL(url, base || void 0).href;
    } catch {
      return url;
    }
  }
  function matchAll(str, re) {
    const out = [];
    let m;
    while ((m = re.exec(str)) !== null) {
      out.push(m);
      if (m.index === re.lastIndex) re.lastIndex++;
    }
    return out;
  }
  function guessType(url) {
    const u = url.split("?")[0].toLowerCase();
    if (u.endsWith(".woff2")) return "font/woff2";
    if (u.endsWith(".woff")) return "font/woff";
    if (u.endsWith(".ttf")) return "font/ttf";
    if (u.endsWith(".otf")) return "font/otf";
    if (u.endsWith(".svg")) return "image/svg+xml";
    if (u.endsWith(".png")) return "image/png";
    if (u.endsWith(".jpg") || u.endsWith(".jpeg")) return "image/jpeg";
    if (u.endsWith(".gif")) return "image/gif";
    if (u.endsWith(".webp")) return "image/webp";
    return "application/octet-stream";
  }
  function utf8Bytes(str) {
    return typeof TextEncoder !== "undefined" ? new TextEncoder().encode(str).length : str.length;
  }
  async function defaultFetchAsset(url) {
    try {
      const r = await fetch(url);
      if (!r.ok) return { ok: false };
      const contentType = (r.headers.get("content-type") || "").split(";")[0];
      const buf = await r.arrayBuffer();
      return {
        ok: true,
        contentType,
        base64: bufferToBase64(buf),
        text: new TextDecoder("utf-8").decode(buf)
      };
    } catch {
      return { ok: false };
    }
  }
  function bufferToBase64(buf) {
    const bytes = new Uint8Array(buf);
    let binary = "";
    const CHUNK2 = 32768;
    for (let i = 0; i < bytes.length; i += CHUNK2) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK2));
    }
    return btoa(binary);
  }
  if (typeof window !== "undefined") {
    window.__DS_serializeSandbox = serializeSandbox;
    window.__DS_defaultFetchAsset = defaultFetchAsset;
  }

  // src/capture/sandbox-runtime.js
  var SANDBOX_RUNTIME = `(function () {
  'use strict';
  function post(msg) { try { parent.postMessage(msg, '*'); } catch (e) {} }

  // Stable-ish CSS selector for a node in the FROZEN clone. Because no app script
  // runs here, the DOM never mutates, so an nth-of-type path stays valid between
  // capture, edit, and replay. Prefer #id when present and unique.
  function cssPath(el) {
    if (!el || el.nodeType !== 1) return '';
    if (el.id && document.querySelectorAll('#' + cssEscape(el.id)).length === 1) {
      return '#' + cssEscape(el.id);
    }
    var parts = [];
    var node = el;
    while (node && node.nodeType === 1 && node !== document.documentElement) {
      var tag = node.nodeName.toLowerCase();
      var parent = node.parentNode;
      if (!parent) { parts.unshift(tag); break; }
      var sibs = [];
      for (var i = 0; i < parent.children.length; i++) {
        if (parent.children[i].nodeName === node.nodeName) sibs.push(parent.children[i]);
      }
      if (sibs.length > 1) {
        var idx = sibs.indexOf(node) + 1;
        tag += ':nth-of-type(' + idx + ')';
      }
      parts.unshift(tag);
      node = parent;
    }
    return parts.join(' > ');
  }
  function cssEscape(s) { return String(s).replace(/[^a-zA-Z0-9_-]/g, '\\\\$&'); }

  // Does this node hold directly-editable text (a leaf with real text content)?
  function isEditableText(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.children.length > 0) return false;
    var t = (el.textContent || '').trim();
    return t.length > 0;
  }

  // A dedicated <style> the runtime owns, for visual cues (annotate) / hints (pulse).
  function styleNode(id) {
    var el = document.getElementById(id);
    if (!el) { el = document.createElement('style'); el.id = id; (document.head || document.documentElement).appendChild(el); }
    return el;
  }
  var hintTimer = null;

  // 1. Click handling \u2014 capture phase so we see it before any (absent) handlers.
  //    Report the clicked element's selector plus its text + editability, so the
  //    editor can open an inline text input (edit mode) or wire navigation (link
  //    mode) from a single message. The public player uses the same selector to
  //    look up linkmap navigation.
  document.addEventListener('click', function (e) {
    var link = e.target.closest && e.target.closest('a[href]');
    if (link) e.preventDefault(); // never navigate away from the clone
    var node = e.target;
    var selector = cssPath(node);
    if (selector) {
      var r = node.getBoundingClientRect ? node.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };
      post({
        type: 'sandbox:click',
        selector: selector,
        text: (node.textContent || '').trim(),
        editable: isEditableText(node),
        rect: { x: r.left, y: r.top, w: r.width, h: r.height },
      });
      post({ type: 'sandbox:event', selector: selector, at: new Date().toISOString() });
    }
  }, true);

  // 2. Apply edits from the parent.
  window.addEventListener('message', function (e) {
    var data = e && e.data;
    if (!data || typeof data !== 'object') return;
    if (data.type === 'sandbox:applyEdits' && data.edits) {
      Object.keys(data.edits).forEach(function (sel) {
        try { var n = document.querySelector(sel); if (n) n.textContent = data.edits[sel]; } catch (err) {}
      });
    }
    // Editor asks for the selector + current text of whatever was clicked; handled
    // inline in the click path above, but the parent can also probe a point.
    if (data.type === 'sandbox:probe' && typeof data.x === 'number') {
      var el = document.elementFromPoint(data.x, data.y);
      if (el) post({ type: 'sandbox:probed', selector: cssPath(el), text: (el.textContent || '').trim(), editable: isEditableText(el) });
    }
    // Editor cue: persistently outline wired (interaction) + edited elements so the
    // author can see what's already configured on the canvas.
    if (data.type === 'sandbox:annotate') {
      var css = '';
      (data.interactions || []).forEach(function (sel) {
        css += sel + '{outline:2px solid #FA7A05 !important;outline-offset:1px !important;cursor:pointer !important;}\\n';
      });
      (data.edits || []).forEach(function (sel) {
        css += sel + '{outline:1px dashed #6366f1 !important;outline-offset:1px !important;}\\n';
      });
      try { styleNode('__sbx_annotate').textContent = css; } catch (err) {}
    }
    // Player hint: briefly pulse an outline on the given selectors (e.g. after a
    // viewer clicks a non-wired area) so they can see what IS clickable.
    if (data.type === 'sandbox:hint' && data.selectors) {
      var pcss = '@keyframes __sbxPulse{0%,100%{outline-color:rgba(250,122,5,0);}50%{outline-color:rgba(250,122,5,1);}}\\n';
      data.selectors.forEach(function (sel) {
        pcss += sel + '{outline:2px solid rgba(250,122,5,0) !important;outline-offset:2px !important;animation:__sbxPulse .6s ease-in-out 3;}\\n';
      });
      try {
        var hn = styleNode('__sbx_hint');
        hn.textContent = pcss;
        clearTimeout(hintTimer);
        hintTimer = setTimeout(function () { hn.textContent = ''; }, 2200);
      } catch (err) {}
    }
  });

  post({ type: 'sandbox:ready' });
})();`;

  // src/capture/sandbox.js
  function bridgedFetch(url) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage({ type: "FETCH_ASSET", url }, (resp) => {
          if (chrome.runtime.lastError || !resp) resolve({ ok: false });
          else resolve(resp);
        });
      } catch {
        resolve({ ok: false });
      }
    });
  }
  async function captureSandboxStep(label, onProgress) {
    const { html, bytes, stats, warnings } = await serializeSandbox(document, {
      fetchAsset: bridgedFetch,
      runtimeScript: SANDBOX_RUNTIME,
      onProgress
    });
    return {
      id: crypto.randomUUID(),
      kind: "sandbox",
      label,
      html,
      bytes,
      stats,
      warnings: warnings || [],
      baseUrl: location.href,
      capturedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
  }

  // src/capture/dispatch.js
  async function captureActiveStep(label, onProgress) {
    const { activeDemoType } = await chrome.storage.local.get(["activeDemoType"]);
    if (activeDemoType === "sandbox") return captureSandboxStep(label, onProgress);
    return captureScreenshotStep(label, onProgress);
  }

  // src/upload.js
  var CHUNK = 24 * 1024 * 1024;
  var UPLOAD_TIMEOUT_MS = 12e4;
  function uploadStep(step, onProgress) {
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
      const { dataUrl, html, ...meta } = step;
      const payload = html != null ? html : dataUrl;
      meta.kind = step.kind || (html != null ? "sandbox" : "screenshot");
      const total = Math.ceil(payload.length / CHUNK);
      try {
        port.postMessage({ kind: "meta", step: meta, total });
        let n = 0;
        for (let i = 0; i < payload.length; i += CHUNK, n++) {
          port.postMessage({ kind: "chunk", index: n, data: payload.slice(i, i + CHUNK) });
          if (onProgress) onProgress(n + 1, total);
        }
        port.postMessage({ kind: "end" });
      } catch (e) {
        finish({ ok: false, error: e.message });
      }
    });
  }

  // src/content-entry.js
  if (!window.__demostackerContentLoaded) {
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
    const session = { recording: false, activeDemoType: "" };
    chrome.storage.local.get(["recording", "activeDemoType"], (d) => {
      session.recording = !!d.recording;
      session.activeDemoType = d.activeDemoType || "";
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local") return;
      if (changes.recording) session.recording = !!changes.recording.newValue;
      if (changes.activeDemoType) session.activeDemoType = changes.activeDemoType.newValue || "";
    });
    function emitStatus(fields) {
      try {
        chrome.runtime.sendMessage({ target: "panel", type: "CAPTURE_STATUS", ...fields }, () => void chrome.runtime.lastError);
      } catch {
      }
    }
    let captureBusy = false;
    async function runSessionCapture(label) {
      if (captureBusy) return { ok: false, error: "A capture is already in progress" };
      captureBusy = true;
      emitStatus({ phase: "capturing", pct: 0 });
      try {
        const base = (label || "").trim() || document.title || location.hostname || "Screen";
        const { sessionScreens = [] } = await chrome.storage.local.get("sessionScreens");
        const effectiveLabel = dedupeLabel(base, sessionScreens.map((s) => s.label));
        const step = await captureActiveStep(effectiveLabel, (done, total) => emitStatus({ phase: "capturing", pct: total ? done / total : 0 }));
        emitStatus({ phase: "uploading", pct: 0 });
        const res = await uploadStep(step, (sent, total) => emitStatus({ phase: "uploading", pct: total ? sent / total : 1 }));
        if (res.ok) emitStatus({ phase: "done", warnings: step.warnings || [], stats: step.stats || null });
        else emitStatus({ phase: "error", error: res.error || "Upload failed" });
        return { ...res, warnings: step.warnings || [], stats: step.stats || null };
      } catch (e) {
        emitStatus({ phase: "error", error: e.message });
        return { ok: false, error: e.message };
      } finally {
        captureBusy = false;
      }
    }
    chrome.runtime.onMessage.addListener((msg, sender, respond) => {
      if (msg.type === "CAPTURE_SCREEN") {
        runSessionCapture(msg.label).then(respond);
        return true;
      }
      return void 0;
    });
    window.addEventListener(
      "keydown",
      (e) => {
        if (e.code !== "KeyC" || !e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
        if (e.repeat || e.isComposing) return;
        if (!session.recording) return;
        const target = e.composedPath ? e.composedPath()[0] : e.target;
        if (isTypingTarget(target)) return;
        e.preventDefault();
        e.stopPropagation();
        if (session.activeDemoType === "video") {
          chrome.runtime.sendMessage({ type: "VIDEO_SNAPSHOT", label: "" }, () => void chrome.runtime.lastError);
        } else if (!captureBusy) {
          runSessionCapture("");
        }
      },
      true
    );
    function dedupeLabel(base, existing) {
      const stem = base.replace(/ · \d+$/, "");
      const taken = existing.filter((l) => (l || "").replace(/ · \d+$/, "") === stem).length;
      return taken ? `${stem} \xB7 ${taken + 1}` : base;
    }
    function isTypingTarget(t) {
      if (!t || !t.tagName) return false;
      return t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable;
    }
  }
})();
