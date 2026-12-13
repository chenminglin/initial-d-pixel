// Local-only workshop saves. Native containers use their supported store;
// browser IndexedDB is isolated to this site's origin and degrades to session use.
import { normalizeTune, tuningSlots } from './tuning.js'
import { vehicleById } from './vehicles.js'
import { audioLevels } from './audio-levels.js'
import { createProgress, LEGACY_FREE_EQUIPMENT_IDS, purchaseEquipment, settleRace } from './garage-economy.js'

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
    this.progress = createProgress()
    this.progressChanged = false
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
      if (stored?.version !== 1 && stored?.version !== 2) return
      if (!this.progressChanged) this.progress = createProgress(stored.progress)
      if (!this.audioChanged) this.audio = audioLevels(stored.audio)
      const oldOwned = new Set(this.progress.owned)
      const oldCars = stored.cars && typeof stored.cars === 'object' ? stored.cars : {}
      for (const [id, value] of Object.entries(oldCars)) {
        if (!vehicleById(id)) continue
        const profile = normalizeTune(id, value)
        if (!this.written.has(id)) this.cars.set(id, profile)
        if (stored.version === 1) {
          for (const [slot, option] of Object.entries(profile)) {
            const equipment = slot + ':' + option
            if (LEGACY_FREE_EQUIPMENT_IDS.includes(equipment)) oldOwned.add(equipment)
          }
        }
      }
      if (stored.version === 1) {
        // Only parts actually fitted in v1 are grandfathered. Neither
        // the existing paid items nor the credits balance are changed.
        this.progress = createProgress({ ...this.progress, owned: [...oldOwned] })
        await this.persist()
      }
    } catch (_) {
      // The workshop remains usable for the current session.
    }
  }

  allowedTune(id, parts) {
    const profile = normalizeTune(id, parts)
    for (const { id: slot, options } of tuningSlots(id)) {
      const item = options.find(option => option.id === profile[slot])
      if (item.equipment && !this.progress.owned.includes(item.equipment)) profile[slot] = 'stock'
    }
    return profile
  }

  get(id) {
    return this.allowedTune(id, this.cars.get(id))
  }

  buy(id) {
    const result = purchaseEquipment(this.progress, id)
    if (result.status === 'purchased') {
      this.progress = result.progress
      this.progressChanged = true
      this.persist()
    }
    return result
  }

  settle(result) {
    const outcome = settleRace(this.progress, result)
    if (outcome.reward > 0 || outcome.progress.finishes > this.progress.finishes || outcome.newUnlocks.length) {
      this.progress = outcome.progress
      this.progressChanged = true
      this.persist()
    }
    return outcome
  }

  save(id, parts) {
    if (!vehicleById(id)) return Promise.resolve(false)
    this.cars.set(id, this.allowedTune(id, parts))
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
      const value = { version: 2, cars, audio: this.audio, progress: this.progress }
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
