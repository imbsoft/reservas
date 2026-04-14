import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ReservationConflictError,
  ReservationValidationError,
  createReservation,
  isValidEcuadorianCedula,
  normalizeCalendarRange,
} from '../../src/academic-calendar/domain/reservationRules.js'

const calendarRange = {
  startDate: '2026-01-01',
  endDate: '2026-12-31',
}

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

test('crea una reserva válida con datos normalizados', () => {
  const reservation = createReservation(validPayload, {
    calendarRange,
    existingReservations: [],
    idFactory: () => 'fixed-id',
    now: new Date('2026-04-10T12:00:00.000Z'),
  })

  assert.equal(reservation.id, 'fixed-id')
  assert.equal(reservation.email, 'ana.vera@example.com')
  assert.equal(reservation.createdAt, '2026-04-10T12:00:00.000Z')
})

test('rechaza dos reservas para el mismo día', () => {
  assert.throws(
    () =>
      createReservation(validPayload, {
        calendarRange,
        existingReservations: [{ reservationDate: '2026-05-18' }],
      }),
    ReservationConflictError,
  )
})

test('rechaza reservas fuera del rango académico', () => {
  assert.throws(
    () =>
      createReservation(
        { ...validPayload, reservationDate: '2027-01-05' },
        { calendarRange, existingReservations: [] },
      ),
    ReservationValidationError,
  )
})

test('valida cédulas ecuatorianas', () => {
  assert.equal(isValidEcuadorianCedula('1720936077'), true)
  assert.equal(isValidEcuadorianCedula('1720936078'), false)
})

test('rechaza rangos académicos inválidos', () => {
  assert.throws(
    () => normalizeCalendarRange({ startDate: '2026-12-31', endDate: '2026-01-01' }),
    ReservationValidationError,
  )
})
