import { EQUIPMENT, equipmentStatus } from './garage-economy.js'

const byId = id => document.getElementById(id)
const guidance = '购买后，在车手页点「改装我的车」安装。'
const icons = {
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
    this.tabs = { appearance: byId('shop-appearance'), performance: byId('shop-performance') }
    for (const [category, tab] of Object.entries(this.tabs)) {
      tab.addEventListener('click', () => this.showCategory(category))
    }
    this.cards = EQUIPMENT.map(item => {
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
      requirement.textContent = '解锁条件：' + item.requirement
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
    this.scroll = { appearance: 0, performance: 0 }
    this.category = null
    this.refresh(this.getProgress())
    this.showCategory('appearance')
  }

  showCategory(category) {
    if (this.category) this.scroll[this.category] = this.list.scrollTop
    this.category = category
    for (const [key, tab] of Object.entries(this.tabs)) tab.setAttribute('aria-pressed', String(key === category))
    for (const { card, item } of this.cards) card.hidden = item.category !== category
    this.list.scrollTop = this.scroll[category]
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
