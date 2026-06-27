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
  /** Selector → target screen id. In viewer mode, clicking a matching element
   *  posts `replica:navigate` to the parent so it can switch screens. */
  links?: Record<string, string>
  /** Published/viewer behaviour: `hidden` edits truly hide (display:none) instead
   *  of the editor's dimmed preview. */
  published?: boolean
}

// The injected runtime, as a string. Uses JSON-injected constants so it carries
// the current edits/variables. Kept dependency-free and defensive.
const RUNTIME = String.raw`
(function () {
  var EDITS = window.__REPLICA_EDITS__ || {};
  var VARS = window.__REPLICA_VARS__ || {};
  var SELECTABLE = !!window.__REPLICA_SELECTABLE__;
  var LINKS = window.__REPLICA_LINKS__ || {};
  var PUBLISHED = !!window.__REPLICA_PUBLISHED__;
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

    // Published viewers truly hide; the editor dims so the author can still see it.
    if (edit.hidden) {
      if (PUBLISHED) { el.style.display = 'none'; } else { el.style.opacity = '0.4'; }
    } else {
      el.style.opacity = '';
      if (PUBLISHED) el.style.removeProperty('display');
    }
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

  // Make linkmap targets clickable. In viewer mode a click bubbles to the navigate
  // handler below; in the editor it just shows the pointer cue.
  function wireLinks() {
    Object.keys(LINKS).forEach(function (sel) {
      var els;
      try { els = document.querySelectorAll(sel); } catch (e) { return; }
      Array.prototype.forEach.call(els, function (el) {
        el.setAttribute('data-replica-link', LINKS[sel]);
        el.style.cursor = 'pointer';
      });
    });
  }
  function highlightLinks(on) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-replica-link]'), function (el) {
      el.style.outline = on ? '2px solid #FA7A05' : '';
      el.style.outlineOffset = on ? '2px' : '';
    });
  }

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

  // Viewer navigation: a click on (or inside) a linked element asks the parent to
  // switch screens. Only active outside edit mode so it never fights selection.
  if (!SELECTABLE) {
    document.addEventListener('click', function (e) {
      var node = e.target;
      var link = node && node.closest ? node.closest('[data-replica-link]') : null;
      if (!link) return;
      e.preventDefault(); e.stopPropagation();
      parent.postMessage({ type: 'replica:navigate', target: link.getAttribute('data-replica-link') }, '*');
    }, true);
  }

  window.addEventListener('message', function (e) {
    var msg = e.data || {};
    if (msg.type === 'replica:apply') { EDITS[msg.selector] = msg.edit; applyEdit(msg.selector, msg.edit); }
    else if (msg.type === 'replica:vars') { VARS = msg.variables || {}; applyAll(); }
    else if (msg.type === 'replica:links') { LINKS = msg.links || {}; wireLinks(); }
    else if (msg.type === 'replica:highlight') { highlightLinks(!!msg.on); }
  });

  applyAll();
  wireLinks();
})();
`

/** Wrap captured HTML with editor instrumentation. Safe to call repeatedly. */
export function instrumentReplicaHtml(html: string, opts: InstrumentOptions): string {
  const head = `<script>
window.__REPLICA_EDITS__ = ${JSON.stringify(opts.edits)};
window.__REPLICA_VARS__ = ${JSON.stringify(opts.variables)};
window.__REPLICA_SELECTABLE__ = ${opts.selectable ? 'true' : 'false'};
window.__REPLICA_LINKS__ = ${JSON.stringify(opts.links ?? {})};
window.__REPLICA_PUBLISHED__ = ${opts.published ? 'true' : 'false'};
</script>`
  const tail = `<script>${RUNTIME}</script>`
  // Inject config in <head> (so it exists before the runtime) and the runtime at
  // the end of <body>. Fall back to append when the tags aren't found.
  let out = html
  out = out.includes('</head>') ? out.replace('</head>', `${head}</head>`) : head + out
  out = out.includes('</body>') ? out.replace('</body>', `${tail}</body>`) : out + tail
  return out
}

/** Instrument a captured screen for the public sandbox viewer: published edits are
 *  applied (hidden truly hides), linkmap targets are clickable, and no selection
 *  chrome is added. */
export function instrumentReplicaForViewer(
  html: string,
  opts: { edits: ScreenEdits; variables: Record<string, string>; links?: Record<string, string> },
): string {
  return instrumentReplicaHtml(html, {
    edits: opts.edits,
    variables: opts.variables,
    links: opts.links ?? {},
    selectable: false,
    published: true,
  })
}
