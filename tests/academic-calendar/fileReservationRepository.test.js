import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { FileReservationRepository } from '../../server/academic-calendar/infrastructure/fileReservationRepository.js'

test('guarda reservas de forma persistente mediante transacción exclusiva', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'academic-calendar-'))
  const filePath = join(directory, 'reservations.json')
  const repository = new FileReservationRepository(filePath)

  const created = await repository.createExclusive(async (reservations) => ({
    value: { id: 'reservation-1', reservationDate: '2026-05-18' },
    reservations: [...reservations, { id: 'reservation-1', reservationDate: '2026-05-18' }],
  }))

  const persisted = JSON.parse(await readFile(filePath, 'utf8'))

  assert.deepEqual(created, { id: 'reservation-1', reservationDate: '2026-05-18' })
  assert.deepEqual(persisted, [{ id: 'reservation-1', reservationDate: '2026-05-18' }])

  await rm(directory, { recursive: true, force: true })
})
