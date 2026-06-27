// Live Capture network recorder — runs in the page's MAIN world at document_start
// (declared separately in the manifest) so it can wrap the *page's own* fetch and
// XMLHttpRequest before any app code runs. Content scripts in the default ISOLATED
// world have their own fetch and can't observe the app's requests, hence MAIN world.
//
// It buffers each response (so a "live" capture can later be replayed against the
// recording) only while recording is ON — toggled by the isolated content script
// over window.postMessage, since the two worlds share the DOM but not JS scope.
// When idle the wrappers are pass-through, so the cost on normal browsing is ~nil.
(function () {
  if (window.__dsRecInstalled) return
  window.__dsRecInstalled = true

  var ON = false
  var LOG = []
  var MAX_ENTRIES = 4000 // safety cap so a chatty app can't exhaust memory
  var MAX_BODY = 8 * 1024 * 1024 // skip recording bodies larger than 8 MB

  function abs(u) {
    try { return new URL(u, location.href).href } catch (e) { return String(u) }
  }
  function record(entry) {
    if (!ON || LOG.length >= MAX_ENTRIES) return
    if (entry.body && entry.body.length > MAX_BODY) return
    LOG.push(entry)
  }
  function isText(ct) { return /text|json|javascript|ecmascript|xml|html|css|svg|application\/x-www-form/i.test(ct || '') }
  function blobToB64(blob) {
    return blob.arrayBuffer().then(function (buf) {
      var bytes = new Uint8Array(buf), bin = '', CH = 0x8000
      for (var i = 0; i < bytes.length; i += CH) {
        bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH))
      }
      return btoa(bin)
    })
  }

  // ── fetch ──────────────────────────────────────────────────────────────────
  var origFetch = window.fetch
  if (origFetch) {
    window.fetch = function (input, init) {
      var method = (init && init.method) || (input && input.method) || 'GET'
      var url = (typeof input === 'string' || input instanceof URL) ? String(input) : (input && input.url) || ''
      var p = origFetch.apply(this, arguments)
      if (ON) {
        p.then(function (res) {
          try {
            var clone = res.clone()
            var ct = clone.headers.get('content-type') || ''
            if (isText(ct)) {
              clone.text().then(function (t) {
                record({ method: method, url: abs(url), status: res.status, ct: ct, body: t, enc: 'text' })
              }, function () {})
            } else {
              clone.blob().then(function (b) {
                blobToB64(b).then(function (b64) {
                  record({ method: method, url: abs(url), status: res.status, ct: ct, body: b64, enc: 'b64' })
                }, function () {})
              }, function () {})
            }
          } catch (e) {}
        }, function () {})
      }
      return p
    }
  }

  // ── XMLHttpRequest ───────────────────────────────────────────────────────────
  var OrigXHR = window.XMLHttpRequest
  if (OrigXHR) {
    var open = OrigXHR.prototype.open
    OrigXHR.prototype.open = function (method, url) {
      this.__dsMethod = method
      this.__dsUrl = url
      return open.apply(this, arguments)
    }
    var send = OrigXHR.prototype.send
    OrigXHR.prototype.send = function () {
      var xhr = this
      if (ON) {
        xhr.addEventListener('load', function () {
          try {
            var ct = xhr.getResponseHeader('content-type') || ''
            var rt = xhr.responseType
            if (rt === '' || rt === 'text') {
              record({ method: xhr.__dsMethod, url: abs(xhr.__dsUrl), status: xhr.status, ct: ct, body: xhr.responseText, enc: 'text' })
            } else if (rt === 'json') {
              record({ method: xhr.__dsMethod, url: abs(xhr.__dsUrl), status: xhr.status, ct: ct || 'application/json', body: JSON.stringify(xhr.response), enc: 'text' })
            } else if (xhr.response) {
              blobToB64(new Blob([xhr.response])).then(function (b64) {
                record({ method: xhr.__dsMethod, url: abs(xhr.__dsUrl), status: xhr.status, ct: ct, body: b64, enc: 'b64' })
              }, function () {})
            }
          } catch (e) {}
        })
      }
      return send.apply(this, arguments)
    }
  }

  // ── control channel (from the isolated content script) ───────────────────────
  window.addEventListener('message', function (e) {
    if (e.source !== window || !e.data || e.data.source !== 'ds-rec-ctl') return
    if (e.data.cmd === 'start') { ON = true; LOG = [] }
    else if (e.data.cmd === 'stop') { ON = false }
    else if (e.data.cmd === 'harvest') {
      window.postMessage({ source: 'ds-rec-dump', id: e.data.id, log: LOG, base: location.href }, location.origin)
    }
  })
})()
