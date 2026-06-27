import type { LiveLogEntry } from './types'

// Live Capture replay engine. Assembles a self-contained, replayable HTML document
// from a captured entry page + recorded network log, so the captured app's own JS
// runs against the recording instead of its real backend. Runs client-side (uses
// DOMParser), producing a string for an iframe srcDoc.
//
// Strategy (best-effort — this is the hard part of Tier 2 and will need iteration
// against real captures):
//   1. Inline static subresources (<script src>, <link rel=stylesheet>, <img>) from
//      the recording so the page boots deterministically without network.
//   2. Inject a shim, before any app script, that patches fetch / XMLHttpRequest /
//      dynamic <script> injection to serve runtime requests (data calls, lazy
//      webpack chunks) from the remaining recorded responses.
//   3. Set <base href> to the original URL so the app's relative requests resolve to
//      the same absolute keys we indexed.
// Anything not in the recording (a genuinely novel query) returns a synthetic 404 —
// the inherent limit of record/replay.

interface IdxEntry { s: number; c: string; b: string; e: 'text' | 'b64' }

function stripHash(u: string): string {
  const i = u.indexOf('#')
  return i === -1 ? u : u.slice(0, i)
}
function absUrl(u: string, base: string): string {
  try {
    return stripHash(new URL(u, base).href)
  } catch {
    return stripHash(u)
  }
}
function keyOf(method: string, absoluteUrl: string): string {
  return method.toUpperCase() + ' ' + absoluteUrl
}
function isJsType(ct: string, url: string): boolean {
  return /javascript|ecmascript/i.test(ct) || /\.m?js(\?|$)/i.test(url)
}

/** Build a replayable HTML document. */
export function buildReplayDoc(entryHtml: string, log: LiveLogEntry[], baseUrl: string): string {
  // Full index of every recorded response, keyed by METHOD + absolute URL.
  const full = new Map<string, LiveLogEntry>()
  for (const e of log) full.set(keyOf(e.method, absUrl(e.url, baseUrl)), e)

  const consumed = new Set<string>()
  const doc = new DOMParser().parseFromString(entryHtml || '<!DOCTYPE html><html><head></head><body></body></html>', 'text/html')
  const head = doc.head || doc.documentElement
  const getEntry = (url: string) => {
    const k = keyOf('GET', absUrl(url, baseUrl))
    const e = full.get(k)
    if (e) consumed.add(k)
    return e
  }

  // 1a. Inline scripts.
  doc.querySelectorAll('script[src]').forEach((el) => {
    const src = el.getAttribute('src') || ''
    const e = getEntry(src)
    if (!e || e.enc !== 'text' || !isJsType(e.ct, src)) {
      el.removeAttribute('integrity')
      return
    }
    const inline = doc.createElement('script')
    const type = el.getAttribute('type')
    if (type) inline.setAttribute('type', type)
    inline.textContent = e.body.replace(/<\/script/gi, '<\\/script')
    el.replaceWith(inline)
  })

  // 1b. Inline stylesheets.
  doc.querySelectorAll('link[rel~="stylesheet"][href]').forEach((el) => {
    const e = getEntry(el.getAttribute('href') || '')
    if (!e || e.enc !== 'text') {
      el.removeAttribute('integrity')
      return
    }
    const style = doc.createElement('style')
    style.textContent = e.body
    el.replaceWith(style)
  })

  // 1c. Inline images / icons as data URIs.
  doc.querySelectorAll('img[src], link[rel~="icon"][href], source[src]').forEach((el) => {
    const attr = el.hasAttribute('src') ? 'src' : 'href'
    const e = getEntry(el.getAttribute(attr) || '')
    if (!e) return
    el.setAttribute(attr, e.enc === 'b64' ? `data:${e.ct};base64,${e.body}` : `data:${e.ct};utf8,${encodeURIComponent(e.body)}`)
  })

  // 2. Runtime index = everything not already inlined (data calls, lazy chunks).
  const idx: Record<string, IdxEntry> = {}
  full.forEach((e, k) => {
    if (consumed.has(k)) return
    idx[k] = { s: e.status, c: e.ct, b: e.body, e: e.enc }
  })

  // 3. <base> + shim, injected before any app script.
  const shim = doc.createElement('script')
  shim.textContent = buildShimSource(baseUrl, idx)
  if (!doc.querySelector('base')) {
    const base = doc.createElement('base')
    base.setAttribute('href', baseUrl)
    head.prepend(base)
  }
  head.prepend(shim)

  return '<!DOCTYPE html>\n' + doc.documentElement.outerHTML
}

// The replay shim, as a string. Patches the network so the app reads from the
// recording. JSON-injected index + base keep it dependency-free.
function buildShimSource(baseUrl: string, idx: Record<string, IdxEntry>): string {
  return (
    'window.__DS_BASE=' + JSON.stringify(baseUrl) + ';' +
    'window.__DS_IDX=' + JSON.stringify(idx) + ';' +
    String.raw`(function(){
  var BASE = window.__DS_BASE, IDX = window.__DS_IDX, MISS = 0, HITS = 0;
  // Fallback map by GET pathname for volatile query strings / cache-busters.
  var byPath = {};
  Object.keys(IDX).forEach(function(k){
    if (k.indexOf('GET ') !== 0) return;
    try { var p = new URL(k.slice(4)).pathname; if (!byPath[p]) byPath[p] = IDX[k]; } catch(e){}
  });
  try { console.log('[ds-replay] active; recorded entries=' + Object.keys(IDX).length + '; base=' + BASE + '; location=' + location.href); } catch(e){}
  // Surface app errors — a blank replay with zero network misses usually means the
  // app threw early (often reading window.location/storage the sandbox lacks).
  window.addEventListener('error', function(ev){
    try { console.error('[ds-replay] ERROR', ev.message, (ev.filename||'')+':'+(ev.lineno||'')); } catch(e){}
    if (parent !== window) try { parent.postMessage({ type:'ds-live-error', message: String(ev.message || 'error') }, '*'); } catch(e){}
  }, true);
  window.addEventListener('unhandledrejection', function(ev){
    var m = (ev && ev.reason && ev.reason.message) || (ev && ev.reason) || 'rejection';
    try { console.error('[ds-replay] REJECTION', String(m)); } catch(e){}
    if (parent !== window) try { parent.postMessage({ type:'ds-live-error', message: 'rejection: ' + String(m) }, '*'); } catch(e){}
  });
  setTimeout(function(){ try { console.log('[ds-replay] summary hits=' + HITS + ' misses=' + MISS); } catch(e){} }, 6000);
  function norm(u){ try { var s = new URL(u, BASE).href; var h = s.indexOf('#'); return h===-1?s:s.slice(0,h); } catch(e){ return String(u); } }
  function find(method, u){
    var abs = norm(u);
    var hit = IDX[method.toUpperCase()+' '+abs];
    if (!hit && method.toUpperCase()==='GET') { try { hit = byPath[new URL(abs).pathname]; } catch(e){} }
    if (hit) { HITS++; return hit; }
    MISS++;
    try { console.warn('[ds-replay] MISS', method, abs); } catch(e){}
    if (parent !== window) try { parent.postMessage({ type:'ds-live-miss', method: method, url: abs }, '*'); } catch(e){}
    return null;
  }
  function bytes(e){ var bin = atob(e.b), a = new Uint8Array(bin.length); for (var i=0;i<bin.length;i++) a[i]=bin.charCodeAt(i); return a; }
  function bodyOf(e){ return e.e==='b64' ? bytes(e) : e.b; }

  // fetch
  var origFetch = window.fetch;
  window.fetch = function(input, init){
    var method = (init && init.method) || (input && input.method) || 'GET';
    var url = (typeof input==='string' || input instanceof URL) ? String(input) : (input && input.url) || '';
    var e = find(method, url);
    if (e) return Promise.resolve(new Response(bodyOf(e), { status: e.s||200, headers: { 'content-type': e.c||'' } }));
    if (origFetch) return origFetch.apply(this, arguments).catch(function(){ return new Response('', { status: 404 }); });
    return Promise.resolve(new Response('', { status: 404 }));
  };

  // XMLHttpRequest (best-effort: serve hits from the index, passthrough misses)
  var OrigXHR = window.XMLHttpRequest;
  function FakeXHR(){
    var xhr = new OrigXHR(); var m='GET', u='';
    var open = xhr.open;
    xhr.open = function(method, url){ m=method; u=url; return open.apply(xhr, arguments); };
    var send = xhr.send;
    xhr.send = function(){
      var e = find(m, u);
      if (!e) return send.apply(xhr, arguments);
      var text = e.e==='b64' ? '' : e.b;
      try {
        Object.defineProperty(xhr, 'readyState', { value: 4, configurable: true });
        Object.defineProperty(xhr, 'status', { value: e.s||200, configurable: true });
        Object.defineProperty(xhr, 'responseText', { value: text, configurable: true });
        Object.defineProperty(xhr, 'response', { value: text, configurable: true });
      } catch(err){}
      setTimeout(function(){
        if (typeof xhr.onreadystatechange==='function') try { xhr.onreadystatechange(); } catch(e2){}
        try { xhr.dispatchEvent(new Event('readystatechange')); } catch(e3){}
        try { xhr.dispatchEvent(new Event('load')); } catch(e4){}
        if (typeof xhr.onload==='function') try { xhr.onload(); } catch(e5){}
      }, 0);
    };
    return xhr;
  }
  FakeXHR.prototype = OrigXHR.prototype;
  window.XMLHttpRequest = FakeXHR;

  // Dynamic <script> injection (webpack JSONP / lazy chunks): swap a recorded src
  // for a blob URL of the recorded JS so the chunk loads from the recording.
  var origCreate = document.createElement.bind(document);
  document.createElement = function(tag){
    var el = origCreate(tag);
    if (String(tag).toLowerCase() === 'script') {
      var nativeSet = el.setAttribute.bind(el);
      try {
        Object.defineProperty(el, 'src', {
          configurable: true,
          get: function(){ return el.getAttribute('src') || ''; },
          set: function(v){
            var e = find('GET', v);
            if (e && e.e==='text') { var blob = new Blob([e.b], { type: 'text/javascript' }); nativeSet('src', URL.createObjectURL(blob)); }
            else nativeSet('src', v);
          },
        });
      } catch(err){}
    }
    return el;
  };
})();`
  )
}
