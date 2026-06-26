// Editor-only instrumentation for Replica screens. The captured HTML is static
// (scripts were stripped at capture time); to make it editable we inject a small
// runtime that (a) applies per-element edits, (b) lets the user hover/click to
// select an element, and (c) talks to the editor via postMessage. This script is
// ONLY added in the editor preview — never in the captured/published HTML.

export interface ReplicaElementEdit {
  /** Replacement text content for a leaf element. */
  text?: string
  /** Bound Personalize variable id; its value overrides `text`. */
  bind?: string
  /** Hidden when the demo is published. */
  hidden?: boolean
  /** Explicitly made non-interactive. */
  nonClickable?: boolean
  mask?: { mode: 'blur' | 'block' | 'replace'; replacement?: string }
  guide?: { kind: 'hotspot' | 'tooltip' | 'modal'; title?: string; body?: string; advance?: boolean }
}

export type ScreenEdits = Record<string, ReplicaElementEdit>

export interface InstrumentOptions {
  edits: ScreenEdits
  /** Variable id → resolved value (for `bind`). */
  variables: Record<string, string>
  /** When true, hover/click selection is active (edit mode). */
  selectable: boolean
}

// The injected runtime, as a string. Uses JSON-injected constants so it carries
// the current edits/variables. Kept dependency-free and defensive.
const RUNTIME = String.raw`
(function () {
  var EDITS = window.__REPLICA_EDITS__ || {};
  var VARS = window.__REPLICA_VARS__ || {};
  var SELECTABLE = !!window.__REPLICA_SELECTABLE__;
  var hovered = null, selected = null;

  function uniqueSelector(el) {
    if (!el || el.nodeType !== 1) return '';
    if (el.id) return '#' + CSS.escape(el.id);
    var parts = [];
    while (el && el.nodeType === 1 && el.tagName.toLowerCase() !== 'html') {
      var tag = el.tagName.toLowerCase();
      var parent = el.parentElement;
      if (!parent) { parts.unshift(tag); break; }
      var sameTag = Array.prototype.filter.call(parent.children, function (c) { return c.tagName === el.tagName; });
      if (sameTag.length > 1) {
        var idx = Array.prototype.indexOf.call(sameTag, el) + 1;
        tag += ':nth-of-type(' + idx + ')';
      }
      parts.unshift(tag);
      if (el.id) { parts.unshift('#' + CSS.escape(el.id)); break; }
      el = parent;
    }
    return parts.join(' > ');
  }

  function q(sel) { try { return document.querySelector(sel); } catch (e) { return null; } }

  function applyEdit(sel, edit) {
    var el = q(sel);
    if (!el) return;
    el.style.removeProperty('filter');
    var old = el.querySelector('[data-replica-overlay]'); if (old) old.remove();

    var text = edit.bind ? (VARS[edit.bind] != null ? VARS[edit.bind] : '') : edit.text;
    if (text != null && !edit.mask) el.textContent = text;

    el.style.opacity = edit.hidden ? '0.4' : '';
    if (edit.nonClickable) el.style.pointerEvents = '';

    if (edit.mask) {
      if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
      if (edit.mask.mode === 'blur') {
        el.style.filter = 'blur(5px)';
      } else if (edit.mask.mode === 'replace') {
        el.textContent = edit.mask.replacement || '••••';
      } else {
        var ov = document.createElement('div');
        ov.setAttribute('data-replica-overlay', '1');
        ov.style.cssText = 'position:absolute;inset:0;background:#14213D;border-radius:4px;';
        el.appendChild(ov);
      }
    }

    if (edit.guide) {
      if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
      var dot = document.createElement('div');
      dot.setAttribute('data-replica-overlay', '1');
      dot.style.cssText = 'position:absolute;top:-9px;left:-9px;width:18px;height:18px;border-radius:999px;background:#FA7A05;box-shadow:0 0 0 6px rgba(250,122,5,0.28);z-index:9;';
      el.appendChild(dot);
    }
  }

  function applyAll() { Object.keys(EDITS).forEach(function (s) { applyEdit(s, EDITS[s]); }); }

  function clearHover() { if (hovered) { hovered.style.outline = ''; hovered = null; } }
  function markSelected(el) {
    if (selected) selected.style.boxShadow = '';
    selected = el;
    if (el) el.style.boxShadow = '0 0 0 2px #FA7A05';
  }

  if (SELECTABLE) {
    document.addEventListener('mouseover', function (e) {
      if (e.target === document.body || e.target.hasAttribute('data-replica-overlay')) return;
      clearHover();
      hovered = e.target;
      if (hovered !== selected) hovered.style.outline = '2px dashed rgba(250,122,5,0.7)';
    }, true);
    document.addEventListener('mouseout', clearHover, true);
    document.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      var el = e.target;
      if (!el || el.hasAttribute('data-replica-overlay')) return;
      clearHover();
      markSelected(el);
      var sel = uniqueSelector(el);
      parent.postMessage({ type: 'replica:select', selector: sel, tag: el.tagName.toLowerCase(), text: el.textContent.trim().slice(0, 400) }, '*');
    }, true);
  }

  window.addEventListener('message', function (e) {
    var msg = e.data || {};
    if (msg.type === 'replica:apply') { EDITS[msg.selector] = msg.edit; applyEdit(msg.selector, msg.edit); }
    else if (msg.type === 'replica:vars') { VARS = msg.variables || {}; applyAll(); }
  });

  applyAll();
})();
`

/** Wrap captured HTML with editor instrumentation. Safe to call repeatedly. */
export function instrumentReplicaHtml(html: string, opts: InstrumentOptions): string {
  const head = `<script>
window.__REPLICA_EDITS__ = ${JSON.stringify(opts.edits)};
window.__REPLICA_VARS__ = ${JSON.stringify(opts.variables)};
window.__REPLICA_SELECTABLE__ = ${opts.selectable ? 'true' : 'false'};
</script>`
  const tail = `<script>${RUNTIME}</script>`
  // Inject config in <head> (so it exists before the runtime) and the runtime at
  // the end of <body>. Fall back to append when the tags aren't found.
  let out = html
  out = out.includes('</head>') ? out.replace('</head>', `${head}</head>`) : head + out
  out = out.includes('</body>') ? out.replace('</body>', `${tail}</body>`) : out + tail
  return out
}
