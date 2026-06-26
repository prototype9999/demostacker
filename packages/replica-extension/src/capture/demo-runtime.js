// The demo runtime is injected as an inline <script> at the bottom of every
// captured screen's <body>. At play time it reads ./linkmap.json and wires click
// handlers so the demo navigates between screens, replicating product flow.

const RUNTIME_SRC = `(async function initReplicaRuntime() {
  let linkmap;
  try {
    linkmap = await fetch('./linkmap.json').then(r => r.json());
  } catch { return; } // static mode — no navigation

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
})();`

export function injectDemoRuntime(clone) {
  const script = document.createElement('script')
  script.id = 'replica-demo-runtime'
  script.textContent = RUNTIME_SRC
  clone.querySelector('body')?.appendChild(script)
}
