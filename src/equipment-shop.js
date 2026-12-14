import { EQUIPMENT, NEW_EQUIPMENT_IDS, equipmentStatus } from './garage-economy.js'
import { columns, rows, shopArtIds } from './equipment-art.js'

const byId = id => document.getElementById(id)
const shopArtCells = new Map(shopArtIds.map((id, i) => [id, i]))
const guidance = '购买后，在车手页点「改装我的车」安装。'
const slotNames = {
  paint: '车漆', decal: '车贴', lights: '灯光', wheels: '轮毂', body: '车身套件', tip: '尾嘴', engine: '引擎',
  gears: '齿比', tires: '轮胎', chassis: '底盘', exhaust: '排气声浪',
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
      const art = document.createElement('span')
      art.className = 'shop-product-art'
      art.setAttribute('aria-hidden', 'true')
      const cell = shopArtCells.get(item.id)
      if (cell !== undefined) {
        const sprite = document.createElement('span')
        sprite.className = 'shop-part-sprite'
        sprite.style.backgroundImage = `url("./art/shop-parts.png?v=${shopArtIds.length}")`
        sprite.style.backgroundSize = (columns * 100) + '% ' + (rows * 100) + '%'
        sprite.style.backgroundPosition =
          (cell % columns) * 100 / (columns - 1) + '% ' +
          Math.floor(cell / columns) * 100 / Math.max(1, rows - 1) + '%'
        art.appendChild(sprite)
      }
      card.append(art, name, price, effect, requirement, buy)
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
    delete this.message.dataset.feedback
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
    // Reset the visual cue without changing live-region text or buy behavior.
    if (this.message.dataset.feedback === 'purchased') {
      delete this.message.dataset.feedback
      if (status === 'purchased') void this.message.offsetWidth
    }
    if (status === 'purchased') this.message.dataset.feedback = status
    this.message.textContent = messages[status] || '没有购买成功，请重试。'
    // The purchased button is now disabled. Keep keyboard users in this scroll region.
    this.list.focus({ preventScroll: true })
  }
}
