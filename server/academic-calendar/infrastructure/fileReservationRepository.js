import { readJsonFile, writeJsonFile } from './jsonFile.js'

export class FileReservationRepository {
  #queue = Promise.resolve()

  constructor(filePath) {
    this.filePath = filePath
  }

  async list() {
    const reservations = await readJsonFile(this.filePath, () => [])
    return Array.isArray(reservations) ? reservations : []
  }

  async createExclusive(mutator) {
    return this.#withLock(async () => {
      const reservations = await this.list()
      const result = await mutator(reservations)
      await writeJsonFile(this.filePath, result.reservations)
      return result.value
    })
  }

  async #withLock(task) {
    const next = this.#queue.then(task, task)
    this.#queue = next.catch(() => {})
    return next
  }
}
