import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { AcademicCalendarUseCases } from '../../server/academic-calendar/application/reservationUseCases.js'
import { FileCalendarRangeRepository } from '../../server/academic-calendar/infrastructure/fileCalendarRangeRepository.js'
import { FileReservationRepository } from '../../server/academic-calendar/infrastructure/fileReservationRepository.js'
import { createHttpServer } from '../../server/academic-calendar/infrastructure/httpServer.js'

const validPayload = {
  reservationDate: '2026-05-18',
  eventType: 'taller',
  eventName: 'Taller de investigación',
  spaceName: 'Auditorio principal',
  lastNames: 'Vera Mora',
  firstNames: 'Ana María',
  nationalId: '1720936077',
  email: 'ana.vera@example.com',
  address: 'Av. Principal 123 y Calle Secundaria',
  phone: '+593 98 765 4321',
}

test('la API HTTP bloquea reservas duplicadas por día', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'academic-calendar-http-'))
  await writeFile(join(directory, 'index.html'), '<!doctype html><p>ok</p>', 'utf8')

  const useCases = new AcademicCalendarUseCases({
    reservationRepository: new FileReservationRepository(
      join(directory, 'data', 'reservations.json'),
    ),
    calendarRangeRepository: new FileCalendarRangeRepository(
      join(directory, 'data', 'calendar-range.json'),
    ),
  })

  const server = createHttpServer({ createServer, useCases, staticRoot: directory })

  t.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    await rm(directory, { recursive: true, force: true })
  })

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const baseUrl = `http://127.0.0.1:${server.address().port}`

  const firstResponse = await fetch(`${baseUrl}/api/reservations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(validPayload),
  })

  const duplicateResponse = await fetch(`${baseUrl}/api/reservations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(validPayload),
  })

  const reservationsResponse = await fetch(`${baseUrl}/api/reservations`)
  const reservationsPayload = await reservationsResponse.json()

  assert.equal(firstResponse.status, 201)
  assert.equal(duplicateResponse.status, 409)
  assert.equal(reservationsPayload.reservations.length, 1)
})
