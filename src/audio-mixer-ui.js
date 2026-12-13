// The caller owns audio playback, persistence and the race pause/resume policy.
export function mountAudioMixer({ initial, onChange, onOpen }) {
  const byId = id => document.getElementById(id)
  const panel = byId('audio-mixer')
  const closeButton = byId('audio-mixer-close')
  const fromPause = byId('pause-audio-settings')
  const channels = { music: byId('volume-music'), effects: byId('volume-effects') }
  const levels = {}
  let opener
  let background = []

  function paint(input) {
    const text = input.value + '%'
    input.previousElementSibling.value = text
    input.style.setProperty('--level', text)
    input.setAttribute('aria-valuetext', text)
  }

  function setValues(values) {
    for (const [key, input] of Object.entries(channels)) {
      if (!Number.isFinite(values[key])) continue
      levels[key] = Math.min(1, Math.max(0, values[key]))
      input.value = Math.round(levels[key] * 100)
      paint(input)
    }
  }
  setValues(initial)

  for (const [key, input] of Object.entries(channels)) {
    const update = () => {
      const next = input.valueAsNumber / 100
      if (levels[key] === next) return
      levels[key] = next
      paint(input)
      onChange({ ...levels })
    }
    input.addEventListener('input', update)
    input.addEventListener('change', update)
  }

  function open(event) {
    if (!panel.hidden) return
    opener = event.currentTarget
    onOpen()
    panel.hidden = false
    background = [...panel.parentElement.children].filter(node => node !== panel && !node.hasAttribute('inert'))
    for (const node of background) node.setAttribute('inert', '')
    channels.music.focus({ preventScroll: true })
  }

  function close() {
    if (panel.hidden) return
    panel.hidden = true
    for (const node of background) node.removeAttribute('inert')
    background = []
    // The launch button in the active HUD is behind the pause screen now.
    const target = byId('game').dataset.mode === 'paused' ? fromPause : opener
    if (target && target.getClientRects().length) target.focus({ preventScroll: true })
  }

  for (const button of [byId('audio-settings'), fromPause]) {
    button.addEventListener('click', open)
    button.addEventListener('keydown', e => {
      if (e.code === 'Space' || e.key === 'Enter') e.stopPropagation()
    })
  }
  closeButton.addEventListener('click', close)
  panel.addEventListener('click', e => {
    if (e.target === panel) close()
  })
  panel.addEventListener('keydown', e => {
    // Preserve native range keys, without passing any of them to driving controls.
    e.stopPropagation()
    if (e.key === 'Escape') {
      e.preventDefault()
      close()
    } else if (e.key === 'Tab') {
      const first = closeButton
      const last = channels.effects
      if (e.shiftKey && e.target === first || !e.shiftKey && e.target === last) {
        e.preventDefault()
        ;(e.shiftKey ? last : first).focus()
      }
    }
  })
  return { setValues, close }
}
