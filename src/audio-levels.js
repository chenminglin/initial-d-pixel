export const DEFAULT_AUDIO_LEVELS = Object.freeze({ music: 0.48, effects: 0.90 })

export function audioLevels(value) {
  const level = key => Number.isFinite(value?.[key])
    ? Math.max(0, Math.min(1, value[key])) : DEFAULT_AUDIO_LEVELS[key]
  return { music: level('music'), effects: level('effects') }
}

export const audioGain = level => level ** 1.5
