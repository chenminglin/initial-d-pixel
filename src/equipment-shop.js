import { EQUIPMENT, NEW_EQUIPMENT_IDS, equipmentStatus } from './garage-economy.js'

const byId = id => document.getElementById(id)
const guidance = '购买后，在车手页点「改装我的车」安装。'
const slotNames = {
  paint: '车漆', wheels: '轮毂', body: '车身套件', tip: '尾嘴', engine: '引擎',
  gears: '齿比', tires: '轮胎', chassis: '底盘', exhaust: '排气声浪',
}
const icons = {
  engine: 'M2 9v9m0-4h3V9h3V6h8v3h3v3l3-2v9l-3-2v3H9l-4-4v-2M9 3h6m-3 0v3',
  paint: 'M12 2C10 6 5 11 5 15a7 7 0 0 0 14 0c0-4-5-9-7-13ZM8 15q0 3 3 3',
  wheels: 'M12 2a10 10 0 1 0 .01 0ZM12 9a3 3 0 1 0 .01 0ZM12 3v6M3 9l6 2m-3 9 4-6m8 6-4-6m7-5-6 2',
  body: 'M2 6l20-3-2 5-8 1-2 8h6l2 3H4l1-3h2l2-8-7 1Z',
  tip: 'M16 5a5 7 0 1 0 .01 14A5 7 0 1 0 16 5ZM16 5H7a5 7 0 1 0 0 14h9m0-10a2 3 0 1 0 .01 6A2 3 0 1 0 16 9Z',
  tires: 'M14 2h-4a7 10 0 0 0 0 20h4M14 2a7 10 0 1 0 .01 20A7 10 0 1 0 14 2ZM14 6a3 6 0 1 0 .01 12A3 6 0 1 0 14 6ZM5 6h3M3 11h4m-4 5h4',
  chassis: 'M7 3h10M12 3v3M6 6h12L6 10l12 1-12 4 12 1-6 2v3m-5 0h10',
  gears: 'M5 4v16m7-16v16m7-16v8H5M3 4h4m3 0h4m3 0h4M3 20h4m3 0h4',
  exhaust: 'M3 9v6h4l5 5V4L7 9ZM16 8q4 4 0 8m3-11q6 7 0 14',
}

function emblem(slot) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  const path = document.createElementNS(ns, 'path')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  path.setAttribute('d', icons[slot] || 'M12 2 22 12 12 22 2 12Z')
  svg.appendChild(path)
  return svg
}

export class EquipmentShop {
  constructor({ getProgress, onBuy }) {
    this.getProgress = getProgress
    this.onBuy = onBuy
    this.list = byId('shop-list')
    this.message = byId('shop-message')
    this.tabs = {}
    this.filters = byId('shop-slots')
    for (const category of ['appearance', 'drive', 'handling', 'sound']) {
      const tab = byId('shop-' + category)
      const count = document.createElement('span')
      const slots = new Set(EQUIPMENT.filter(item => item.category === category).map(item => item.slot))
      tab.appendChild(count)
      tab.addEventListener('click', () => this.showCategory(category))
      this.tabs[category] = { tab, count, slots }
    }
    this.cards = [...EQUIPMENT].sort((a, b) => a.price - b.price).map(item => {
      const card = document.createElement('article')
      card.dataset.equipment = item.id
      card.dataset.slot = item.slot
      const name = document.createElement('h3')
      name.textContent = item.name
      const price = document.createElement('b')
      price.textContent = item.price + ' CR'
      const effect = document.createElement('p')
      effect.textContent = item.description
      const requirement = document.createElement('small')
      if (item.compatible?.length) {
        const fit = document.createElement('strong')
        fit.textContent = '仅 ' + item.compatible.map(id => id.toUpperCase()).join('、')
        requirement.appendChild(fit)
      }
      if (NEW_EQUIPMENT_IDS.includes(item.id)) {
        const badge = document.createElement('strong')
        badge.className = 'shop-new'
        badge.textContent = '新上架'
        requirement.appendChild(badge)
      }
      requirement.append(item.requirement ? '解锁条件：' + item.requirement : '仅需积分')
      const buy = document.createElement('button')
      buy.type = 'button'
      buy.dataset.buy = item.id
      buy.addEventListener('click', () => this.purchase(item))
      card.append(emblem(item.slot), name, price, effect, requirement, buy)
      this.list.appendChild(card)
      return { card, item, buy }
    })
  }

  open() {
    this.scroll = {}
    this.selectedSlots = {}
    this.category = null
    this.refresh(this.getProgress())
    this.showCategory('appearance')
  }

  showCategory(category) {
    if (this.category) this.scroll[this.category] = this.list.scrollTop
    this.category = category
    for (const [key, { tab }] of Object.entries(this.tabs)) tab.setAttribute('aria-pressed', String(key === category))
    this.filters.textContent = ''
    const { slots } = this.tabs[category]
    this.filters.hidden = slots.size <= 1
    if (!this.filters.hidden) {
      for (const slot of ['all', ...slots]) {
        const filter = document.createElement('button')
        filter.type = 'button'
        filter.dataset.shopSlot = slot
        filter.textContent = slot === 'all' ? '全部' : slotNames[slot]
        filter.setAttribute('aria-controls', 'shop-list')
        filter.addEventListener('click', () => this.showSlot(slot))
        this.filters.appendChild(filter)
      }
    }
    this.showSlot(this.selectedSlots[category] || 'all')
    this.list.scrollTop = this.scroll[category] || 0
  }

  showSlot(slot) {
    this.selectedSlots[this.category] = slot
    for (const button of this.filters.children) {
      button.setAttribute('aria-pressed', String(button.dataset.shopSlot === slot))
    }
    for (const { card, item } of this.cards) {
      card.hidden = item.category !== this.category || (slot !== 'all' && item.slot !== slot)
    }
    this.list.scrollTop = 0
    this.message.textContent = guidance
  }

  refresh(progress) {
    byId('shop-credits').textContent = progress.credits
    for (const { card, item, buy } of this.cards) {
      const status = equipmentStatus(progress, item)
      card.dataset.status = status
      const shortage = item.price - progress.credits
      buy.disabled = status !== 'available' || shortage > 0
      buy.textContent = status === 'owned' ? '已拥有' : status === 'locked' ? '未解锁'
        : shortage > 0 ? '差 ' + shortage + ' CR' : '购买'
      buy.setAttribute('aria-label', item.name + '，' + item.price + ' CR，' + buy.textContent)
    }
    for (const [category, { count }] of Object.entries(this.tabs)) {
      const items = this.cards.filter(({ item }) => item.category === category)
      const owned = items.filter(({ card }) => card.dataset.status === 'owned').length
      count.textContent = '已购 ' + owned + '/' + items.length
      count.setAttribute('aria-label', '已拥有 ' + owned + ' 件，共 ' + items.length + ' 件')
    }
  }

  purchase(item) {
    const { status, progress } = this.onBuy(item.id)
    this.refresh(progress)
    const messages = {
      purchased: '已购买' + item.name + '，请到「改装我的车」安装。',
      locked: '尚未解锁：' + item.requirement,
      owned: '已拥有' + item.name + '，无需重复购买。',
      insufficient: '车库积分不足，参加比赛赚取更多积分。',
    }
    this.message.textContent = messages[status] || '没有购买成功，请重试。'
    // The purchased button is now disabled. Keep keyboard users in this scroll region.
    this.list.focus({ preventScroll: true })
  }
}
