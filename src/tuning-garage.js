import { tuningSlots, normalizeTune, tuneVehicle } from './tuning.js'

const byId = id => document.getElementById(id)
const metrics = { speed: '极速', acceleration: '加速', grip: '抓地', drift: '漂移' }

export class TuningGarage {
  constructor({ preview, audition, stopAudition, onSave, ownsEquipment = () => false }) {
    this.preview = preview
    this.audition = audition
    this.stopAudition = stopAudition
    this.onSave = onSave
    this.ownsEquipment = ownsEquipment
    this.parts = byId('tune-parts')
    this.status = byId('tune-status')
    this.listen = byId('tune-listen')
    this.context = byId('tune-preview').getContext('2d')
    this.context.imageSmoothingEnabled = false
    this.animate = this.animate.bind(this)
    this.tabs = { appearance: byId('tune-appearance'), performance: byId('tune-performance') }
    for (const [group, tab] of Object.entries(this.tabs)) {
      tab.addEventListener('click', () => this.showGroup(group))
    }
    this.stats = Object.entries(metrics).map(([key, name]) => {
      const row = document.createElement('div')
      row.dataset.tuneStat = key
      const label = document.createElement('dt')
      label.textContent = name
      const value = document.createElement('dd')
      const delta = document.createElement('dd')
      row.append(label, value, delta)
      byId('tune-stats').appendChild(row)
      return { key, value, delta }
    })
    this.listen.addEventListener('click', () => this.toggleAudio())
    byId('tune-reset').addEventListener('click', () => {
      if (!this.vehicle) return
      this.draft = normalizeTune(this.vehicle.id)
      this.update()
      this.status.textContent = '已恢复原厂，保存后生效'
    })
    byId('tune-save').addEventListener('click', () => this.save())
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.vehicle) this.stopAudio()
    })
  }
  setSaving(saving) {
    for (const control of byId('tune-shop').querySelectorAll('button, select')) control.disabled = saving
    byId('tune-save').textContent = saving ? '保存中…' : '保存并返回'
  }
  async save() {
    if (!this.vehicle || this.pending) return
    this.stopAudio()
    const snapshot = normalizeTune(this.vehicle.id, this.draft)
    this.pending = snapshot
    this.setSaving(true)
    this.status.textContent = '正在保存改装方案'
    try {
      await this.onSave(this.vehicle.id, snapshot)
      if (this.pending === snapshot) this.status.textContent = '改装已保存'
    } catch {
      if (this.pending === snapshot) this.status.textContent = '保存失败，请重试'
    } finally {
      if (this.pending === snapshot) {
        this.pending = null
        this.setSaving(false)
      }
    }
  }
  open(vehicle, profile) {
    this.close()
    this.vehicle = vehicle
    this.draft = normalizeTune(vehicle.id, profile)
    this.angle = -0.65
    this.lastDraw = 0
    byId('tune-car-name').textContent = vehicle.shortName
    this.parts.textContent = ''
    this.controls = tuningSlots(vehicle.id).map(slot => {
      const card = document.createElement('div')
      const label = document.createElement('label')
      const select = document.createElement('select')
      const hint = document.createElement('small')
      label.textContent = slot.label
      label.htmlFor = select.id = 'tune-part-' + slot.id
      hint.id = select.id + '-hint'
      select.dataset.tuneSlot = slot.id
      select.setAttribute('aria-describedby', hint.id)
      for (const option of slot.options) {
        const locked = option.equipment && !this.ownsEquipment(option.equipment)
        const choice = new Option(locked ? option.label + '（商店未购）' : option.label, option.id)
        choice.disabled = !!locked
        select.add(choice)
      }
      select.addEventListener('change', () => {
        if (select.selectedOptions[0]?.disabled) {
          select.value = this.draft[slot.id]
          return
        }
        this.draft[slot.id] = select.value
        this.update()
      })
      card.append(label, select, hint)
      this.parts.appendChild(card)
      return { slot, card, select, hint }
    })
    this.showGroup('appearance')
    this.update()
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.frame = requestAnimationFrame(this.animate)
    }
  }
  close() {
    if (this.pending) {
      this.pending = null
      this.setSaving(false)
    }
    if (this.frame) cancelAnimationFrame(this.frame)
    this.frame = 0
    this.stopAudio()
    this.vehicle = null
    this.draft = null
  }
  showGroup(group) {
    this.stopAudio()
    for (const [key, button] of Object.entries(this.tabs)) button.setAttribute('aria-pressed', String(key === group))
    for (const { slot, card } of this.controls) card.hidden = slot.group !== group
    this.parts.scrollTop = 0
  }
  update() {
    this.stopAudio()
    this.build = tuneVehicle(this.vehicle, this.draft)
    for (const { slot, card, select, hint } of this.controls) {
      select.value = this.draft[slot.id]
      hint.textContent = slot.options.find(option => option.id === select.value).description
      card.classList.toggle('tune-changed', select.value !== 'stock')
    }
    for (const { key, value, delta } of this.stats) {
      const percent = Math.round((this.build.physics[key] / this.vehicle.physics[key] - 1) * 1000) / 10
      value.textContent = (100 + percent).toFixed(1)
      delta.textContent = (percent > 0 ? '+' : '') + percent.toFixed(1) + '%'
      delta.dataset.direction = percent > 0 ? 'up' : percent < 0 ? 'down' : 'same'
    }
    this.status.textContent = this.build.performanceModified ? '性能改装 · 保存后生效' : '原厂性能 · 保存后生效'
    this.draw()
  }
  toggleAudio() {
    if (!this.vehicle) return
    if (this.timer) {
      this.stopAudio()
      this.status.textContent = '已停止试听'
    } else if (this.audition(this.vehicle, this.build.sound)) {
      this.listen.setAttribute('aria-pressed', 'true')
      this.listen.textContent = '停止试听'
      this.status.textContent = '正在试听发动机与排气声'
      this.timer = setTimeout(() => {
        this.stopAudio()
        this.status.textContent = '试听结束'
      }, 3200)
    } else {
      this.status.textContent = '无法试听，请检查声音设置'
    }
  }
  stopAudio() {
    if (!this.timer) return
    clearTimeout(this.timer)
    this.timer = null
    this.stopAudition()
    this.listen.setAttribute('aria-pressed', 'false')
    this.listen.textContent = '试听声浪'
    this.status.textContent = '已停止试听'
  }
  animate(time) {
    if (!this.vehicle) return
    if (time - this.lastDraw >= 66) {
      this.angle += .034
      this.lastDraw = time
      this.draw()
    }
    this.frame = requestAnimationFrame(this.animate)
  }
  draw() {
    const sprite = this.preview(this.vehicle.id, this.angle, this.build.visual)
    this.context.clearRect(0, 0, 96, 96)
    if (sprite) this.context.drawImage(sprite, 0, 0, 96, 96)
  }
}
