// The stick owns one pointer; every pedal and physical key owns its own action.
const deadzone = 0.085
export function horizontalStrength(offset, travel) {
  if (!Number.isFinite(offset) || !(travel > 0)) return 0
  const raw = Math.max(-1, Math.min(1, offset / travel))
  const amount = Math.abs(raw)
  return amount <= deadzone ? 0 : Math.sign(raw) * (amount - deadzone) / (1 - deadzone)
}

export function bindInputs(control, update, enabled = () => !control.closest('[hidden]')) {
  const active = new Map()
  const steering = control.querySelector('#steering')
  const pedals = ['drift', 'nitro'].map((key) => [key, control.querySelector('#' + key)])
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
  let stick = null
  let analog = 0
  let shownSteer
  function send(cancel = false) {
    const keys = new Set(active.values())
    const boost = keys.has('nitro')
    const digital = Number(keys.has('right')) - Number(keys.has('left'))
    const steer = digital || analog
    if (shownSteer !== steer) {
      steering.style.setProperty('--steer', String(steer))
      const percent = Math.round(Math.abs(steer) * 100)
      steering.setAttribute('aria-valuenow', String(Math.round(steer * 100)))
      steering.setAttribute('aria-valuetext', percent ? (steer < 0 ? '左转 ' : '右转 ') + percent + '%' : '居中')
      shownSteer = steer
    }
    steering.classList.toggle('held', stick !== null || digital !== 0)
    for (const [key, el] of pedals) el.classList.toggle('held', keys.has(key))
    const spray = boost && !nitro && !cancel
    nitro = boost
    update({ steer, drift: keys.has('drift'), spray, cancel })
  }
  function clear() {
    active.clear()
    stick = null
    analog = 0
    send(true)
  }
  function aim(x) {
    const box = steering.getBoundingClientRect()
    const travel = parseFloat(getComputedStyle(steering).getPropertyValue('--steering-travel')) || box.width * 0.35
    return horizontalStrength(x - (box.left + box.width / 2), travel)
  }
  function move(id, x) {
    if (id !== stick) return
    const next = aim(x)
    if (next === analog) return
    analog = next
    send()
  }
  function end(id, cancel = false) {
    if (id === stick) {
      stick = null
      analog = 0
    } else if (!active.delete(id)) return
    send(cancel)
  }
  function start(e, id, target, x) {
    if (!enabled()) return false
    if (target.closest('#steering') === steering) {
      e.preventDefault()
      if (stick !== null) return false
      stick = id
      analog = aim(x)
    } else {
      const button = target.closest('[data-input]')
      if (!button || !pedals.some(([key, el]) => button === el)) return false
      e.preventDefault()
      active.set(id, button.id)
    }
    send()
    return true
  }
  if (window.PointerEvent) {
    control.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !start(e, e.pointerId, e.target, e.clientX)) return
      if (control.setPointerCapture) control.setPointerCapture(e.pointerId)
    })
    window.addEventListener('pointermove', (e) => move(e.pointerId, e.clientX))
    window.addEventListener('pointerup', (e) => end(e.pointerId))
    window.addEventListener('pointercancel', (e) => end(e.pointerId, true))
    window.addEventListener('lostpointercapture', (e) => end(e.pointerId, true))
  } else {
    for (const name of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) {
      control.addEventListener(
        name,
        (e) => {
          for (const point of Array.from(e.changedTouches)) {
            if (name === 'touchstart') start(e, point.identifier, point.target, point.clientX)
            else if (name === 'touchmove') {
              if (point.identifier === stick) e.preventDefault()
              move(point.identifier, point.clientX)
            } else end(point.identifier, name === 'touchcancel')
          }
        },
        { passive: false },
      )
    }
    control.addEventListener('mousedown', (e) => {
      if (e.button === 0) start(e, 'mouse', e.target, e.clientX)
    })
    window.addEventListener('mousemove', (e) => move('mouse', e.clientX))
    window.addEventListener('mouseup', () => end('mouse'))
  }
  window.addEventListener('keydown', (e) => {
    if (!bindings[e.code] || !enabled()) return
    e.preventDefault()
    if (e.repeat || active.has(e.code)) return
    active.set(e.code, bindings[e.code])
    send()
  })
  window.addEventListener('keyup', (e) => end(e.code))
  return clear
}
