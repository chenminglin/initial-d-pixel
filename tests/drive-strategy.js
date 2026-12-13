// A repeatable controller for full-length race regressions. Scoring is based on
// covered metres, so these fractions express a driving style, not input windows.
export function driftDriver(start = 0, end = 1, useNitro = false) {
  let selected = -1
  return (race) => {
    const turn = race.turn
    if (race.down && (!turn || turn.index !== selected || race.player.s >= turn.start + end * turn.length)) {
      race.release()
      race.steer = 0
    }
    if (!race.down && turn && turn.index !== selected &&
        race.player.s >= turn.start + start * turn.length && race.player.s < turn.start + end * turn.length) {
      selected = turn.index
      race.steer = turn.dir
      race.press()
    }
    if (useNitro && !race.down && race.eta > 0.8 && race.charge >= 1) race.spray()
  }
}
