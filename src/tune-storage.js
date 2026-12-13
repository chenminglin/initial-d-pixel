// Local-only workshop saves. Native containers use their supported store;
// browser IndexedDB is isolated to this site's origin and degrades to session use.
import { normalizeTune } from './tuning.js'
import { vehicleById } from './vehicles.js'
import { audioLevels } from './audio-levels.js'

const key = 'akina.tunes.v1'
const databaseName = 'akina-workshop'
const storeName = 'profiles'

function openDatabase() {
  if (!window.indexedDB) return Promise.resolve(null)
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(databaseName, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(storeName)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => resolve(null)
  })
}

function databaseRead(db) {
  return new Promise((resolve, reject) => {
    const request = db.transaction(storeName).objectStore(storeName).get(key)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function databaseWrite(db, value) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite')
    tx.objectStore(storeName).put(value, key)
    tx.oncomplete = () => resolve(true)
    tx.onabort = tx.onerror = () => reject(tx.error)
  })
}

export class TuneStore {
  constructor() {
    this.cars = new Map()
    this.written = new Set()
    this.pending = Promise.resolve()
    this.audio = audioLevels()
    this.audioChanged = false
  }

  async load(platform) {
    try {
      let stored
      if (platform.sdk) {
        this.sdk = platform.version >= 9460 ? platform.sdk : null
        if (this.sdk?.getStorage) {
          const result = await this.sdk.getStorage({ key })
          stored = result && result.data ? JSON.parse(result.data) : null
        }
      } else {
        this.db = await openDatabase()
        if (this.db) stored = await databaseRead(this.db)
      }
      if (stored?.version === 1 && !this.audioChanged) this.audio = audioLevels(stored.audio)
      if (stored?.version === 1 && stored.cars && typeof stored.cars === 'object') {
        for (const [id, value] of Object.entries(stored.cars)) {
          if (vehicleById(id) && !this.written.has(id)) this.cars.set(id, normalizeTune(id, value))
        }
      }
    } catch (_) {
      // The workshop remains usable for the current session.
    }
  }

  get(id) {
    return normalizeTune(id, this.cars.get(id))
  }

  save(id, parts) {
    if (!vehicleById(id)) return Promise.resolve(false)
    this.cars.set(id, normalizeTune(id, parts))
    this.written.add(id)
    return this.persist()
  }

  setAudio(value) {
    this.audio = audioLevels(value)
    this.audioChanged = true
  }

  persist() {
    const write = async () => {
      const cars = {}
      this.cars.forEach((profile, vehicleId) => { cars[vehicleId] = profile })
      const value = { version: 1, cars, audio: this.audio }
      try {
        if (this.sdk?.setStorage) {
          const result = await this.sdk.setStorage({ key, data: JSON.stringify(value) })
          return result?.errMsg === 'setStorage:ok'
        }
        if (this.db) return await databaseWrite(this.db, value)
      } catch (_) {}
      return false
    }
    this.pending = this.pending.then(write)
    return this.pending
  }
}
