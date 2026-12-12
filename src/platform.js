// All container access is optional and stays outside the race simulation.
function version(options) {
  const value = options && options.miniToolEnv && options.miniToolEnv.buildVersion
  return /^[1-9]\d{6,}$/.test(String(value)) && Number.isSafeInteger(+value)
    ? Math.floor(+value / 1000)
    : 0
}
const key = 'akina.best.v2'
export class Platform {
  constructor(element) {
    this.el = element
    this.best = Infinity
    this.version = 0
    this.query = 0
  }
  async init() {
    const x = window.xhs
    if (!x || !x.miniTool) return
    const sdk = (this.sdk = x.miniTool)
    try {
      this.version = version(x.launchOptions)
      if (!this.version && sdk.getLaunchOptions) this.version = version(await sdk.getLaunchOptions())
      this.layout()
      if (this.version >= 9460 && sdk.getStorage) {
        const result = await sdk.getStorage({ key })
        const old = result.data && JSON.parse(result.data)
        if (Number.isFinite(old) && old > 0) this.best = Math.min(this.best, old)
      }
    } catch (e) {
      /* Continue with the session record only. */
    }
  }
  async layout() {
    if (this.version < 9490 || !this.sdk.getWindowInfo) return
    const id = ++this.query
    try {
      const info = await this.sdk.getWindowInfo()
      if (id !== this.query) return
      const safe = info.safeArea || {},
        menu = info.menuButtons || {}
      const buttons =
        menu.capsule && menu.capsule.width ? [menu.capsule] : [menu.back, menu.share, menu.me]
      const t = Math.max(safe.top || 0, ...buttons.map((b) => (b && b.bottom) || 0))
      const l = Math.max(safe.left || 0, (info.gestureArea && info.gestureArea.right) || 0)
      const b = Math.max(0, (info.windowHeight || innerHeight) - (safe.bottom || innerHeight))
      const r = Math.max(0, (info.windowWidth || innerWidth) - (safe.right || innerWidth))
      this.el.classList.toggle('compact', innerHeight * 0.215 - innerWidth * 0.133 < t + 54)
      for (const k of ['t', 'l', 'b', 'r']) this.el.style.setProperty('--' + k, { t, l, b, r }[k] + 'px')
    } catch (e) {
      /* CSS safe-area insets remain active. */
    }
  }
  async record(value) {
    if (value >= this.best) return
    this.best = value
    if (this.version < 9460 || !this.sdk.setStorage) return
    try {
      const res = await this.sdk.setStorage({ key, data: JSON.stringify(value) })
      if (!res || res.errMsg !== 'setStorage:ok') console.warn('成绩仅保留在本次游戏中')
    } catch (e) {
      console.warn('本次成绩未持久化')
    }
  }
}
