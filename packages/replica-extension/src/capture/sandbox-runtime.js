// Sandbox runtime — injected into every captured HTML file as the ONLY script.
//
// The original page's scripts are stripped, so the captured DOM is frozen. This
// small runtime gives the otherwise-static clone three behaviours, all via
// postMessage to the parent frame (editor or public player):
//   1. Intercept clicks: block link navigation, report the clicked element's CSS
//      selector so the parent can wire click→screen navigation (linkmap).
//   2. Apply text edits pushed from the parent ({ selector: newText }).
//   3. Emit interaction events for analytics when viewed outside the editor.
//
// Exported as a string so the serialiser can embed it. Keep it dependency-free
// and resilient — it runs inside arbitrary captured markup.

export const SANDBOX_RUNTIME = `(function () {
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

  // 1. Click handling — capture phase so we see it before any (absent) handlers.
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
})();`
