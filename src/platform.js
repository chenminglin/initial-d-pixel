// All container access is optional and stays outside the race simulation.
function version(options) {
  const value = options && options.miniToolEnv && options.miniToolEnv.buildVersion
  return /^[1-9]\d{6,}$/.test(String(value)) && Number.isSafeInteger(+value)
    ? Math.floor(+value / 1000)
    : 0
}
const key = 'akina.best.v2'
const recordKey = (courseId) => courseId === 'akina' ? key : key + '.' + courseId
export class Platform {
  constructor(element) {
    this.el = element
    this.best = Infinity
    this.courseBests = new Map()
    this.version = 0
    this.query = 0
  }
  async init(courseIds = ['akina']) {
    const x = window.xhs
    if (!x || !x.miniTool) return
    const sdk = (this.sdk = x.miniTool)
    try {
      this.version = version(x.launchOptions)
      if (!this.version && sdk.getLaunchOptions) this.version = version(await sdk.getLaunchOptions())
      this.layout()
      if (this.version >= 9460 && sdk.getStorage) {
        await Promise.all(courseIds.map(async (id) => {
          try {
            const result = await sdk.getStorage({ key: recordKey(id) })
            this.remember(result.data && JSON.parse(result.data), id)
          } catch (_) {}
        }))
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
  bestFor(courseId = 'akina') {
    return courseId === 'akina' ? this.best : (this.courseBests.get(courseId) || Infinity)
  }
  remember(value, courseId) {
    if (!Number.isFinite(value) || value <= 0 || value >= this.bestFor(courseId)) return false
    if (courseId === 'akina') this.best = value
    else this.courseBests.set(courseId, value)
    return true
  }
  async record(value, courseId = 'akina') {
    if (!this.remember(value, courseId)) return
    const storageKey = recordKey(courseId)
    if (this.version < 9460 || !this.sdk.setStorage) return
    try {
      const res = await this.sdk.setStorage({ key: storageKey, data: JSON.stringify(value) })
      if (!res || res.errMsg !== 'setStorage:ok') console.warn('成绩仅保留在本次游戏中')
    } catch (e) {
      console.warn('本次成绩未持久化')
    }
  }
}
