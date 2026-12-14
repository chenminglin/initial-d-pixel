import { images, clamp } from './draw.js'
import { grid } from './night.js'
import { Race, DT, format, raceDifficulty } from './race.js'
import { COURSES, DEFAULT_COURSE, courseById } from './course.js'
import { rewards } from './scenery.js'
import { bindInputs } from './input.js'
import { World } from './world.js'
import { Sound } from './audio.js'
import { mountAudioMixer } from './audio-mixer-ui.js'
import { Platform } from './platform.js'
import { Garage } from './garage.js'
import { TuningGarage } from './tuning-garage.js'
import { EquipmentShop } from './equipment-shop.js'
import { newVehicleUnlocks, vehicleUnlocked } from './vehicle-unlocks.js'
import { tuneVehicle } from './tuning.js'
import { TuneStore } from './tune-storage.js'
import { DriverHUD } from './driver-hud.js'
import { DEFAULT_VEHICLE, VEHICLES, randomRivals, rivalVehicleFor, vehicleById } from './vehicles.js'

const $ = (id) => document.getElementById(id)
const game = $('game'),
  screen = $('world'),
  ctx = screen.getContext('2d', { alpha: false })
const sound = new Sound(),
  platform = new Platform(game),
  driverHud = new DriverHUD(),
  tunes = new TuneStore()
let scene,
  art,
  world,
  race,
  mode = 'home',
  previous,
  frame = 0,
  last = 0,
  acc = 0,
  clock = 0,
  slow = 0
let garage,
  garageReturn = 'home',
  selectedVehicle = DEFAULT_VEHICLE,
  selectedRival = rivalVehicleFor(DEFAULT_VEHICLE.id),
  selectedCourse = DEFAULT_COURSE,
  selectedRaceMode = 'duel',
  selectedDifficulty = 'normal',
  activeTune,
  raceVehicles = [],
  markers = [],
  lastRankOrder = ''
let remaining = 0,
  view = -1,
  ready = false,
  lastJudged = null
const text = (id, value) => {
  const el = $(id)
  if (el.textContent !== String(value)) el.textContent = value
}
const show = (id, value) => {
  $(id).hidden = !value
}
const active = () => mode === 'playing' || mode === 'count'
function recordText() {
  const best = platform.bestFor(selectedCourse.id)
  text('best', isFinite(best) ? selectedCourse.name + '纪录  ' + format(best) : '')
}
const courseIds = COURSES.map(course => course.id)
let mixSaveTimer
const mixer = mountAudioMixer({
  initial: tunes.audio,
  onOpen: () => pause(),
  onChange: (value) => {
    tunes.setAudio(value)
    sound.setLevels(tunes.audio)
    clearTimeout(mixSaveTimer)
    mixSaveTimer = setTimeout(() => { mixSaveTimer = undefined; tunes.persist() }, 140)
  },
})
const storedSettings = platform.init(courseIds.concat(courseIds.map(id => id + '.tuned')))
  .then(() => tunes.load(platform)).then(() => {
    mixer.setValues(tunes.audio)
    sound.setLevels(tunes.audio)
    recordText()
  })
function resize() {
  if (!art) return
  const ratio = game.clientWidth / game.clientHeight
  if (!(ratio > 0 && isFinite(ratio))) return
  const h = ['home', 'help', 'garage'].includes(mode) ? 360 : Math.max(432, Math.ceil(213 / ratio))
  const w = Math.max(1, Math.round(h * ratio))
  if (!scene || screen.width !== w || screen.height !== h) {
    screen.width = w
    screen.height = h
    ctx.imageSmoothingEnabled = false
    if (h === 360) {
      scene = grid(art, w, h)
      scene(ctx, clock)
    } else if (race) world.draw(ctx, race)
  }
  platform.layout()
}
function stop() {
  if (frame) cancelAnimationFrame(frame)
  frame = 0
  last = 0
  acc = 0
}
function request() {
  if (scene && !frame && !document.hidden && (active() || mode === 'home'))
    frame = requestAnimationFrame(loop)
}
function setMode(next) {
  const before = mode
  mode = next
  if (before === 'garage' && mode !== 'garage' && garage) garage.close()
  game.dataset.mode = mode
  driverHud.setMode(mode)
  show('home', mode === 'home' || mode === 'help')
  show('race', !!race && (active() || mode === 'paused'))
  show('help', mode === 'home')
  show('pause', active())
  show('dialog', mode === 'help' || mode === 'paused' || mode === 'finish')
  show('report', mode === 'finish')
  show('change-car', mode === 'finish')
  show('rules', mode === 'help')
  show('back', mode !== 'help')
  if (mode === 'home') recordText()
  resize()
  request()
}
function openGarage() {
  if (!ready || !garage) return
  garageReturn = mode === 'finish' ? 'finish' : 'home'
  stop()
  setMode('garage')
  garage.setMatch(selectedVehicle.id, selectedRival.id, selectedRaceMode, selectedCourse.id)
  garage.open()
}
function leaveGarage() {
  setMode(garageReturn)
  $(garageReturn === 'finish' ? 'change-car' : 'start').focus()
}
function start(vehicleId, rivalId = selectedRival.id, raceMode = selectedRaceMode, courseId = selectedCourse.id, difficulty = selectedDifficulty) {
  if (!ready) return
  const chosen = vehicleById(vehicleId)
  if (chosen && vehicleUnlocked(chosen.id, tunes.progress)) selectedVehicle = chosen
  if (!vehicleUnlocked(selectedVehicle.id, tunes.progress)) selectedVehicle = DEFAULT_VEHICLE
  selectedCourse = courseById(courseId) || selectedCourse
  selectedRaceMode = raceMode === 'group' ? 'group' : 'duel'
  const group = selectedRaceMode === 'group'
  selectedDifficulty = raceDifficulty(difficulty)
  selectedRival = rivalVehicleFor(selectedVehicle.id, group ? selectedRival.id : rivalId)
  const opponents = group ? randomRivals(selectedVehicle.id) : [selectedRival]
  activeTune = tuneVehicle(selectedVehicle, tunes.get(selectedVehicle.id))
  raceVehicles = [selectedVehicle, ...opponents]
  lastRankOrder = ''
  stop()
  world.setCourse(selectedCourse)
  world.setVehicle(selectedVehicle.id, opponents.map((vehicle) => vehicle.id), activeTune.visual)
  driverHud.setDrivers(selectedVehicle, group ? null : selectedRival)
  world.reset()
  game.dataset.vehicle = selectedVehicle.id
  game.dataset.tuning = activeTune.performanceModified ? 'modified' : 'stock'
  game.dataset.course = selectedCourse.id
  game.dataset.difficulty = selectedDifficulty
  game.dataset.raceMode = selectedRaceMode
  game.dataset.rivalVehicle = group ? '' : selectedRival.id
  game.dataset.rivalVehicles = opponents.map((vehicle) => vehicle.id).join(',')
  race = new Race(activeTune.physics, group ? opponents.map((vehicle) => vehicle.physics) : selectedRival.physics, selectedCourse, selectedDifficulty)
  for (const marker of markers.slice(1)) marker.remove()
  markers = [$('rival')]
  for (let i = 1; i < opponents.length; i++) {
    const marker = document.createElement('i')
    marker.className = 'rival-progress'
    marker.setAttribute('aria-hidden', 'true')
    $('rival').parentNode.appendChild(marker)
    markers.push(marker)
  }
  markers.forEach((marker, i) => {
    marker.style.background = group ? opponents[i].accent : ''
  })
  race.view = view
  remaining = 3
  lastJudged = null
  clearInputs()
  slow = 0
  sound.configure(selectedVehicle.id, activeTune.sound)
  sound.start()
  sound.countdown(false)
  setMode('count')
  hud()
}
function pause() {
  if (!active()) return
  previous = mode
  stop()
  clearInputs()
  sound.stop()
  // Preserve distance already scored in the bend but don't bank held drift input across a pause.
  race.cancelDrift()
  text('heading', '比赛暂停')
  text('continue', '继续比赛')
  setMode('paused')
}
function finish() {
  if (mode !== 'playing') return
  stop()
  clearInputs()
  const { win, delta, rank, place } = race.report()
  const group = selectedRaceMode === 'group'
  const { id: courseId, name: courseName, bends } = race.course
  const before = tunes.progress
  const { reward, newUnlocks } = tunes.settle({
    finish: race.finish, place, mode: selectedRaceMode, difficulty: race.difficulty,
    course: courseId, perfect: race.perfect, hits: race.hits,
  })
  sound.finish(win)
  const tuned = activeTune.performanceModified
  const scoreKey = tuned ? courseId + '.tuned' : courseId
  const recordLabel = courseName + (tuned ? '改装纪录' : '纪录')
  const best = race.finish < platform.bestFor(scoreKey)
  platform.record(race.finish, scoreKey)
  text('heading', group ? win ? '四车赛夺冠！' : '四车赛 · 第 ' + place + ' 名' : win ? '冲线胜利！' : '惜败对手')
  text('continue', group ? '随机对手，再跑一局' : '同一对阵再来一局')
  text('change-car', group ? '返回车库' : '调整对阵')
  const report = $('report')
  report.textContent = ''
  const rankEl = document.createElement('strong')
  rankEl.textContent = group ? place + ' / ' + raceVehicles.length : rank
  report.appendChild(rankEl)
  const rows = group ? [
    ...race.standings().map((row) => [
      '#' + row.rank + ' ' + (row.index === 0 ? '你 · ' : '') + raceVehicles[row.index].driver,
      (row.projected ? '预计 ' : '') + format(row.finish),
    ]),
    ['完美漂移', race.perfect + ' / ' + bends.length],
    [recordLabel, format(platform.bestFor(scoreKey))],
  ] : [
    ['本局对阵', selectedVehicle.shortName + ' vs ' + selectedRival.shortName],
    [best ? '完赛时间 · 新纪录' : '完赛时间', format(race.finish)],
    [win ? '领先' : '落后', Math.abs(delta).toFixed(2) + ' 秒'],
    ['完美漂移', race.perfect + ' / ' + bends.length],
    ['最高连击', race.longest + ' ×'],
    [recordLabel, format(platform.bestFor(scoreKey))],
  ]
  for (const [i, [label, value]] of rows.entries()) {
    const p = document.createElement('p'),
      b = document.createElement('b')
    p.textContent = label
    if (i === (group ? 0 : 1)) p.className = 'race-highlight'
    if (i === rows.length - 1) p.className = 'race-record'
    b.textContent = value
    p.appendChild(b)
    report.appendChild(p)
  }
  const rewards = document.createElement('p')
  rewards.className = 'shop-reward'
  rewards.textContent = '比赛奖励'
  const amount = document.createElement('b')
  amount.textContent = '+' + reward + ' CR'
  rewards.appendChild(amount)
  report.insertBefore(rewards, report.children[1] || null)
  if (newUnlocks.length) {
    const unlock = document.createElement('p')
    unlock.className = 'shop-unlocks'
    unlock.textContent = '商店上新：' + newUnlocks.map(item => item.name).join('、')
    report.insertBefore(unlock, rewards.nextSibling)
  }
  const newCars = newVehicleUnlocks(before, tunes.progress)
  if (newCars.length) {
    const unlock = document.createElement('p')
    unlock.className = 'shop-unlocks car-unlocks'
    unlock.textContent = '已解锁车辆：' + newCars.map(car => car.shortName).join('、')
    report.insertBefore(unlock, rewards.nextSibling)
  }
  driverHud.results(win, group ? place : 0)
  setMode('finish')
}
function hud() {
  const r = race, s = r.player.s, group = selectedRaceMode === 'group'
  const { finish, zone, features, splits, bends } = r.course
  const bots = r.bots || [r.bot]
  const standings = group ? r.standings() : null
  const playerRank = standings && standings.find(row => row.index === 0).rank
  const targetRow = standings && standings.find(row => row.index !== 0)
  const target = targetRow ? bots[targetRow.index - 1] : r.bot
  const diff = Math.min(finish, target.s) - Math.min(finish, s)
  if (group) {
    const order = standings.map(row => row.index).join(',')
    if (order !== lastRankOrder) {
      driverHud.setStandings(standings.map(row => ({
        key: row.index, rank: row.rank, player: row.index === 0, vehicle: raceVehicles[row.index],
      })))
      lastRankOrder = order
    }
  }
  driverHud.update(r, mode)
  text('speed', Math.round(r.player.speed * 3.6))
  text('stage', zone(s).name + ' · ' + Math.min(bends.length, r.index + 1) + '/' + bends.length)
  text(
    'gap',
    (group ? '第 ' + playerRank + '/' + raceVehicles.length + ' · ' : '') +
    (Math.abs(diff) < 0.2
      ? '并驾齐驱'
      : (diff > 0 ? '落后 ' : '领先 ') + Math.abs(diff).toFixed(1) + ' m') +
      (!group && r.bot.drifting ? ' · 对手漂移' : ''),
  )
  text('timer', format(r.time))
  $('fill').style.width = clamp(s / finish) * 100 + '%'
  markers.forEach((marker, i) => {
    marker.style.left = clamp(bots[i].s / finish) * 100 + '%'
  })
  const turn = r.turn,
    eta = r.eta,
    inTurn = r.inScoredTurn
  show('call', !!turn && (eta < 1.75 || inTurn))
  if (turn) {
    const dir = turn.dir * view
    $('call').className = inTurn ? 'now' : ''
    const direction = dir < 0 ? 'left' : 'right'
    if ($('call').dataset.dir !== direction) $('call').dataset.dir = direction
    if ($('call').dataset.icon !== direction) $('call').dataset.icon = direction
    text('turn', dir < 0 ? '左弯' : '右弯')
    text('guide', r.drifting ? '漂移中' : inTurn ? '方向＋漂移' : '前方弯道')
    const progress = inTurn ? (s - turn.start) / turn.length : clamp(1 - eta / 1.75)
    $('bar').firstChild.style.transform = 'scaleX(' + clamp(progress) + ')'
  }
  const feature = features[r.player.cursor]
  if ($('call').hidden && feature && feature.s - s < 115 && s > 0) {
    const fork = splits.find((f) => feature.s === f.start + 65)
    const side = feature.side * view
    show('call', true)
    $('call').className = 'feature'
    $('call').dataset.icon = fork || !side ? '' : side < 0 ? 'left' : 'right'
    text('turn', fork ? '分岔' : side < 0 ? '左侧' : side > 0 ? '右侧' : '前方')
    text(
      'guide',
      fork
        ? side < 0
          ? '左加速 · 右集氮'
          : '左集氮 · 右加速'
        : feature.kind === 'charge'
          ? '补充氮气'
          : feature.kind === 'jump'
            ? '飞跃跳台'
            : '加速带',
    )
    $('bar').firstChild.style.transform = 'scaleX(' + clamp(1 - (feature.s - s) / 115) + ')'
  }
  $('nitro').classList.toggle('full', r.charge >= 1)
  $('nitro').classList.toggle('active', r.nitro > 0)
  $('nitro').querySelector('i').style.transform =
    'scaleX(' + (r.nitro > 0 ? r.nitro / 2.15 : r.charge) + ')'
  text(
    'charge',
    r.nitro > 0 ? '喷射中' : r.charge >= 1 ? '氮气喷射' : '氮气 ' + Math.floor(r.charge * 100) + '%',
  )
  text('drift', r.drifting ? '漂移中' : '漂移')
  const result = r.last && r.time - r.last.time < 1.15
  const countdown = remaining > 0 || r.time < 0.8
  const signal = $('signal')
  const count = Math.ceil(remaining)
  let feedback = countdown
    ? count > 0 ? (count % 2 ? 'count-odd' : 'count-even') : 'go'
    : result ? r.last.grade === 'PERFECT' ? 'perfect' : 'drift' : ''
  let cue = countdown ? (count > 0 ? count : 'GO!') : result ? r.last.grade : ''
  let cueColor = result && r.last.grade === 'MISS' ? '#ff706a' : '#ffdc4b'
  let combo = result ? (r.combo > 1 ? r.combo + ' COMBO' : r.last.hint) : ''
  if (!countdown && r.impact > 0.36) {
    feedback = 'impact'
    cue = '擦墙！'
    combo = '转向回正'
    cueColor = '#ff8560'
  } else if (!countdown && r.nitro > 0 && !result) {
    feedback = 'boost'
    cue = 'NITRO'
    cueColor = '#65faff'
  } else if (!countdown && !result && r.lastDrift && r.time - r.lastDrift.time < 0.65) {
    feedback = 'boost'
    cue = '漂移小喷'
    cueColor = '#65faff'
  }
  if (!countdown && r.impact < 0.36 && r.pickup && r.time - r.pickup.time < 0.78) {
    const reward = rewards[r.pickup.kind]
    feedback = 'pickup'
    cue = reward.name
    combo = ''
    cueColor = reward.edge
    if (!r.pickup.played) {
      sound.pickup(r.pickup.kind)
      r.pickup.played = true
    }
  }
  signal.classList.toggle('count', countdown)
  if (signal.dataset.feedback !== feedback) signal.dataset.feedback = feedback
  if (signal.style.getPropertyValue('--cue-color') !== cueColor) signal.style.setProperty('--cue-color', cueColor)
  text('signal', cue)
  text('combo', combo)
  if (r.last !== lastJudged) {
    lastJudged = r.last
    const f = r.last.grade === 'MISS' ? 125 : r.last.grade === 'PERFECT' ? 988 : 659
    sound.tone(f, 0.2)
    if (r.last.grade === 'PERFECT') sound.tone(1318, 0.25, 0.05, 'square', 0.09)
  }
}
function loop(t) {
  frame = 0
  if (document.hidden) return
  const dt = last ? Math.min(0.25, (t - last) / 1000) : 0
  if (mode === 'home' && last && dt < 0.041) {
    request()
    return
  }
  last = t
  clock += dt
  if (mode === 'home') scene(ctx, clock)
  else if (active()) {
    slow = clamp(slow + (dt > 0.03 ? 1 : -0.2), 0, 50)
    if (slow > 27) world.low = true
    if (slow < 3) world.low = false
    acc += dt
    while (acc >= DT && !race.finish) {
      acc -= DT
      if (mode === 'count') {
        const n = Math.ceil(remaining)
        remaining = Math.max(0, remaining - DT)
        if (Math.ceil(remaining) !== n) sound.countdown(!remaining)
        if (!remaining) setMode('playing')
      } else race.tick()
    }
    world.draw(ctx, race)
    hud()
    sound.update(race, mode === 'playing')
    if (race.finish) finish()
  }
  request()
}
function switchView() {
  view *= -1
  game.dataset.view = view < 0 ? 'down' : 'up'
  text('view-label', view < 0 ? '向下' : '向上')
  if (race) {
    race.view = view
    race.steer *= -1
    world.draw(ctx, race)
    hud()
  }
}
game.dataset.view = 'down'
$('view').addEventListener('click', switchView)
const clearInputs = bindInputs($('control'), (input) => {
  if (!race || !active()) return
  race.steer = input.steer * view
  if (input.cancel) {
    race.cancelDrift()
    return
  }
  if (input.drift && !race.down) race.press()
  if (!input.drift && race.down) race.release()
  if (mode === 'playing') {
    if (input.spray) race.spray()
    hud()
  }
}, active)
window.addEventListener('keydown', (e) => {
  if (mode === 'garage') return
  if (e.code === 'Space') {
    e.preventDefault()
    if (e.repeat) return
    if (mode === 'home') openGarage()
    else if (mode === 'paused' || mode === 'finish') $('continue').click()
  }
  if (e.code === 'KeyV' && !e.repeat && (active() || mode === 'home')) switchView()
  if (e.code === 'Escape' && !e.repeat) {
    if (active()) pause()
    else if (mode === 'help' || mode === 'paused') $('continue').click()
  }
})
$('audio').addEventListener('click', () => {
  sound.toggle(active())
  $('audio').classList.toggle('muted', sound.muted)
  $('audio').setAttribute('aria-label', sound.muted ? '开启声音' : '静音')
})
$('start').addEventListener('click', () => {
  if (ready) openGarage()
  else boot()
})
$('pause').addEventListener('click', pause)
$('change-car').addEventListener('click', openGarage)
$('help').addEventListener('click', () => {
  stop()
  text('heading', '漂移指南')
  text('continue', '知道了')
  setMode('help')
})
$('continue').addEventListener('click', () => {
  if (mode === 'paused') {
    sound.start()
    setMode(previous)
    hud()
  } else if (mode === 'finish') start()
  else setMode('home')
})
$('back').addEventListener('click', () => {
  stop()
  sound.stop()
  race = null
  setMode('home')
})
window.addEventListener('resize', resize)
window.addEventListener('blur', () => {
  pause()
  sound.stopAudition()
})
function hide() {
  if (mixSaveTimer !== undefined) {
    clearTimeout(mixSaveTimer)
    mixSaveTimer = undefined
    tunes.persist()
  }
  pause()
  sound.stopAudition()
  stop()
  sound.stop()
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hide()
  else request()
})
window.addEventListener('pagehide', hide)
window.addEventListener('pageshow', request)
async function boot() {
  const button = $('start'),
    span = button.querySelector('span')
  button.disabled = true
  span.textContent = '准备中'
  try {
    art = await images(['sun-grid', 'snow-grid'])
    resize()
    request()
    const stacks = await images([
      ...VEHICLES.map(({ id }) => 'vehicle-' + id),
      'snow0', 'snow1', 'snow2', 'snow3',
    ])
    world = new World(stacks)
    const workshop = new TuningGarage({
      preview: (id, angle, visual) => world.previewVehicle(id, angle, visual),
      audition: (vehicle, parts) => sound.audition(vehicle.id, parts),
      stopAudition: () => sound.stopAudition(),
      ownsEquipment: id => tunes.progress.owned.includes(id),
      onSave: async (id, tune) => {
        const saved = await Promise.race([tunes.save(id, tune), new Promise(resolve => setTimeout(() => resolve(false), 700))])
        if (garage.step === 'tuning' && garage.match?.player === id && workshop.pending === tune) garage.returnFromTune()
        return saved
      },
    })
    garage = new Garage({
      vehicles: VEHICLES,
      courses: COURSES,
      initialId: selectedVehicle.id,
      initialRivalId: selectedRival.id,
      initialCourseId: selectedCourse.id,
      preview: (id, angle, player) => world.previewVehicle(id, angle,
        player ? tuneVehicle(vehicleById(id), tunes.get(id)).visual : undefined),
      workshop,
      equipmentShop: new EquipmentShop({ getProgress: () => tunes.progress, onBuy: id => tunes.buy(id) }),
      getTune: id => tunes.get(id),
      getProgress: () => tunes.progress,
      onSelect: () => {},
      onStart: start,
      onBack: leaveGarage,
    })
    await Promise.race([storedSettings, new Promise(resolve => setTimeout(resolve, 850))])
    ready = true
    span.textContent = '选车挑战'
  } catch (e) {
    console.error(e)
    span.textContent = '重新加载'
  }
  button.disabled = false
}
boot()
