// Every pointer and physical key owns one action. Moving between arrows does
// not lift the other thumb; cancel, pause and focus loss clear all sources.
export function bindInputs(control, update) {
  const active = new Map()
  const bindings = {
    ArrowLeft: 'left',
    KeyA: 'left',
    ArrowRight: 'right',
    KeyD: 'right',
    ShiftLeft: 'drift',
    ShiftRight: 'drift',
    Space: 'drift',
    KeyX: 'nitro',
    KeyN: 'nitro',
  }
  let nitro = false
  function send(cancel = false) {
    const keys = new Set(active.values())
    const boost = keys.has('nitro')
    const state = {
      steer: Number(keys.has('right')) - Number(keys.has('left')),
      drift: keys.has('drift'),
      spray: boost && !nitro,
      cancel,
    }
    nitro = boost
    for (const id of ['left', 'right', 'drift', 'nitro'])
      document.getElementById(id).classList.toggle('held', keys.has(id))
    update(state)
  }
  function clear() {
    active.clear()
    send(true)
  }
  function assign(id, key) {
    if (key === active.get(id)) return
    if (key) active.set(id, key)
    else active.delete(id)
    send()
  }
  function move(id, x, y) {
    const key = active.get(id)
    if (key !== 'left' && key !== 'right') return
    const el = document.elementFromPoint(x, y)
    const hit = el && el.closest('[data-input]')
    if (hit && (hit.id === 'left' || hit.id === 'right')) assign(id, hit.id)
  }
  function start(e, id, target) {
    const button = target.closest('[data-input]')
    if (!button) return
    e.preventDefault()
    assign(id, button.id)
  }
  if (window.PointerEvent) {
    control.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return
      start(e, e.pointerId, e.target)
      if (active.has(e.pointerId) && control.setPointerCapture) control.setPointerCapture(e.pointerId)
    })
    window.addEventListener('pointermove', (e) => move(e.pointerId, e.clientX, e.clientY))
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
      window.addEventListener(name, (e) => assign(e.pointerId, undefined))
  } else {
    for (const name of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) {
      control.addEventListener(
        name,
        (e) => {
          for (let i = 0; i < e.changedTouches.length; i++) {
            const point = e.changedTouches[i]
            if (name === 'touchstart') start(e, point.identifier, point.target)
            else if (name === 'touchmove') move(point.identifier, point.clientX, point.clientY)
            else assign(point.identifier, undefined)
          }
        },
        { passive: false },
      )
    }
    control.addEventListener('mousedown', (e) => start(e, 'mouse', e.target))
    window.addEventListener('mousemove', (e) => move('mouse', e.clientX, e.clientY))
    window.addEventListener('mouseup', () => assign('mouse', undefined))
  }
  window.addEventListener('keydown', (e) => {
    if (!bindings[e.code] || e.repeat || control.closest('[hidden]')) return
    e.preventDefault()
    assign(e.code, bindings[e.code])
  })
  window.addEventListener('keyup', (e) => assign(e.code, undefined))
  return clear
}
