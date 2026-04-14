import { createServer } from 'node:http'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { AcademicCalendarUseCases } from './application/reservationUseCases.js'
import { FileCalendarRangeRepository } from './infrastructure/fileCalendarRangeRepository.js'
import { FileReservationRepository } from './infrastructure/fileReservationRepository.js'
import { createHttpServer } from './infrastructure/httpServer.js'

const currentDir = dirname(fileURLToPath(import.meta.url))
const projectRoot = resolve(currentDir, '..', '..')
const port = Number(process.env.PORT ?? 4173)
const host = process.env.HOST ?? '127.0.0.1'

const useCases = new AcademicCalendarUseCases({
  reservationRepository: new FileReservationRepository(
    resolve(projectRoot, 'data', 'reservations.json'),
  ),
  calendarRangeRepository: new FileCalendarRangeRepository(
    resolve(projectRoot, 'data', 'calendar-range.json'),
  ),
})

const server = createHttpServer({
  createServer,
  useCases,
  staticRoot: resolve(projectRoot, 'dist'),
})

server.listen(port, host, () => {
  console.log(`Calendario académico listo en http://${host}:${port}`)
})
