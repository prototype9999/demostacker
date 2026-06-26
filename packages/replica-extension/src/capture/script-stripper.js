// Removes all live behaviour from the clone: scripts, manifests, refresh metas,
// iframes, inline event handlers, and form submission. The only script that
// survives is the demo runtime injected afterwards.

export function stripScripts(clone) {
  clone.querySelectorAll('script').forEach((el) => el.remove())
  clone.querySelectorAll('link[rel="manifest"]').forEach((el) => el.remove())
  clone.querySelectorAll('meta[http-equiv="refresh"]').forEach((el) => el.remove())
  clone.querySelectorAll('iframe').forEach((el) => el.remove())

  const events = [
    'onclick', 'ondblclick', 'onmouseover', 'onmouseout', 'onmousedown', 'onmouseup',
    'onfocus', 'onblur', 'onchange', 'onsubmit', 'onreset', 'onkeydown', 'onkeyup',
    'onkeypress', 'onload', 'onerror', 'onscroll',
  ]
  clone.querySelectorAll('*').forEach((el) => events.forEach((a) => el.removeAttribute(a)))

  clone.querySelectorAll('form').forEach((f) => {
    f.setAttribute('action', '#')
    f.setAttribute('method', 'get')
    f.setAttribute('onsubmit', 'return false')
  })
}
