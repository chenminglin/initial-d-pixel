import test from 'node:test'
import assert from 'node:assert/strict'
import { Platform } from '../src/platform.js'
test('container version gate, capsule clearance and record persistence', async () => {
  const values = {}
  const el = {
    style: {
      setProperty: (k, v) => {
        values[k] = v
      },
    },
    classList: { toggle() {} },
  }
  global.innerHeight = 844
  global.innerWidth = 390
  const calls = []
  global.window = {
    xhs: {
      miniTool: {
        getLaunchOptions: async () => ({ miniToolEnv: { buildVersion: '9550012' } }),
        getStorage: async () => ({ data: '120.4' }),
        getWindowInfo: async () => ({
          safeArea: { top: 35, bottom: 812 },
          menuButtons: { capsule: { width: 76, bottom: 66 } },
        }),
        setStorage: async (arg) => {
          calls.push(arg)
          return { errMsg: 'setStorage:ok' }
        },
      },
    },
  }
  const p = new Platform(el)
  await p.init()
  assert.equal(values['--t'], '66px')
  assert.equal(values['--b'], '32px')
  await p.record(121)
  await p.record(119.9)
  assert.deepEqual(calls, [{ key: 'akina.best.v2', data: '119.9' }])
  delete window.xhs.miniTool.getLaunchOptions
  const q = new Platform(el)
  await q.init()
  await q.record(143)
  assert.equal(q.best, 143)
  assert.equal(calls.length, 1)
})
