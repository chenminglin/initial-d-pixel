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

test('records are independent per course and supported host storage keeps them on reload', async () => {
  const values = new Map([['akina.best.v2', '111.7']])
  const ids = ['akina', 'akagi', 'myogi']
  global.window = { xhs: {
    launchOptions: { miniToolEnv: { buildVersion: '9480012' } },
    miniTool: {
      getStorage: async ({ key }) => ({ data: values.get(key) }),
      setStorage: async ({ key, data }) => {
        values.set(key, data)
        return { errMsg: 'setStorage:ok' }
      },
    },
  } }
  const first = new Platform({})
  await first.init(ids)
  assert.equal(first.bestFor('akina'), 111.7)
  assert.equal(first.bestFor('akagi'), Infinity)
  await first.record(82, 'akagi')
  await first.record(90, 'akagi')
  await first.record(100, 'myogi')
  const next = new Platform({})
  await next.init(ids)
  assert.equal(next.bestFor('akina'), 111.7)
  assert.equal(next.bestFor('akagi'), 82)
  assert.equal(next.bestFor('myogi'), 100)
})
