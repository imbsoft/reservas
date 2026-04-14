import {
  defaultCalendarRange,
  normalizeCalendarRange,
} from '../../../src/academic-calendar/domain/reservationRules.js'
import { readJsonFile, writeJsonFile } from './jsonFile.js'

export class FileCalendarRangeRepository {
  constructor(filePath) {
    this.filePath = filePath
  }

  async get() {
    const range = await readJsonFile(this.filePath, defaultCalendarRange)

    try {
      return normalizeCalendarRange(range)
    } catch {
      return defaultCalendarRange()
    }
  }

  async save(input) {
    const range = normalizeCalendarRange(input)
    await writeJsonFile(this.filePath, range)
    return range
  }
}
