const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const PHONE_PATTERN = /^\+?[0-9][0-9\s().-]{5,22}[0-9]$/

export const EVENT_TYPES = Object.freeze([
  { value: 'clase-especial', label: 'Clase especial' },
  { value: 'examen', label: 'Examen' },
  { value: 'tutoria', label: 'Tutoría' },
  { value: 'taller', label: 'Taller' },
  { value: 'reunion', label: 'Reunión académica' },
  { value: 'ceremonia', label: 'Ceremonia' },
  { value: 'otro', label: 'Otro evento' },
])

export const RESERVATION_STATUSES = Object.freeze({
  PENDING: 'pendiente',
  CONFIRMED: 'confirmada',
  CANCELLED: 'cancelada',
})

export class ReservationValidationError extends Error {
  constructor(messages) {
    super(messages.join(' '))
    this.name = 'ReservationValidationError'
    this.messages = messages
    this.statusCode = 422
  }
}

export class ReservationConflictError extends Error {
  constructor(date) {
    super(`La fecha ${date} ya está reservada.`)
    this.name = 'ReservationConflictError'
    this.date = date
    this.statusCode = 409
  }
}

export function defaultCalendarRange(today = new Date()) {
  const year = today.getFullYear()
  return {
    startDate: `${year}-01-01`,
    endDate: `${year}-12-31`,
  }
}

export function normalizeCalendarRange(input = defaultCalendarRange()) {
  const startDate = normalizeDate(input.startDate)
  const endDate = normalizeDate(input.endDate)
  const errors = []

  if (!startDate || !isIsoDate(startDate)) {
    errors.push('La fecha de inicio del calendario no es válida.')
  }

  if (!endDate || !isIsoDate(endDate)) {
    errors.push('La fecha de fin del calendario no es válida.')
  }

  if (startDate && endDate && startDate > endDate) {
    errors.push('La fecha de inicio debe ser anterior o igual a la fecha de fin.')
  }

  if (startDate && endDate && isIsoDate(startDate) && isIsoDate(endDate)) {
    const days = daysBetween(startDate, endDate)
    if (days > 370) {
      errors.push('El rango del calendario no debe superar un año académico.')
    }
  }

  if (errors.length > 0) {
    throw new ReservationValidationError(errors)
  }

  return { startDate, endDate }
}

export function createReservation(input, context = {}) {
  const calendarRange = normalizeCalendarRange(
    context.calendarRange ?? defaultCalendarRange(),
  )
  const normalized = normalizeReservationInput(input)
  const errors = validateReservation(normalized, calendarRange)

  if (errors.length > 0) {
    throw new ReservationValidationError(errors)
  }

  assertDateAvailable(normalized.reservationDate, context.existingReservations ?? [])

  const now = context.now ?? new Date()
  const idFactory = context.idFactory ?? createClientId

  return {
    id: idFactory(),
    ...normalized,
    status: RESERVATION_STATUSES.PENDING,
    createdAt: now.toISOString(),
  }
}

export function normalizeReservationInput(input = {}) {
  return {
    reservationDate: normalizeDate(input.reservationDate),
    eventType: normalizeText(input.eventType),
    eventName: normalizeText(input.eventName),
    spaceName: normalizeText(input.spaceName),
    lastNames: normalizeText(input.lastNames),
    firstNames: normalizeText(input.firstNames),
    nationalId: normalizeNationalId(input.nationalId),
    email: normalizeText(input.email).toLowerCase(),
    address: normalizeText(input.address),
    phone: normalizePhone(input.phone),
    notes: normalizeText(input.notes ?? ''),
  }
}

export function validateReservation(input, calendarRange) {
  const errors = []

  if (!input.reservationDate || !isIsoDate(input.reservationDate)) {
    errors.push('Selecciona una fecha válida para la reserva.')
  } else if (!isDateWithinRange(input.reservationDate, calendarRange)) {
    errors.push('La fecha seleccionada está fuera del periodo habilitado.')
  }

  if (!EVENT_TYPES.some((eventType) => eventType.value === input.eventType)) {
    errors.push('Selecciona un tipo de evento válido.')
  }

  if (input.eventName.length < 3) {
    errors.push('El nombre del evento debe tener al menos 3 caracteres.')
  }

  if (input.spaceName.length < 3) {
    errors.push('Selecciona o escribe el espacio solicitado.')
  }

  if (input.lastNames.length < 2) {
    errors.push('Ingresa los apellidos de la estudiante.')
  }

  if (input.firstNames.length < 2) {
    errors.push('Ingresa los nombres de la estudiante.')
  }

  if (!isValidEcuadorianCedula(input.nationalId)) {
    errors.push('Ingresa un número de cédula ecuatoriana válido.')
  }

  if (!EMAIL_PATTERN.test(input.email)) {
    errors.push('Ingresa un correo electrónico válido.')
  }

  if (input.address.length < 5) {
    errors.push('Ingresa una dirección completa.')
  }

  if (!PHONE_PATTERN.test(input.phone) || countDigits(input.phone) < 7) {
    errors.push('Ingresa un teléfono válido.')
  }

  return errors
}

export function assertDateAvailable(date, reservations) {
  const taken = reservations.some((reservation) => reservation.reservationDate === date)

  if (taken) {
    throw new ReservationConflictError(date)
  }
}

export function isDateReserved(date, reservations) {
  return reservations.some((reservation) => reservation.reservationDate === date)
}

export function isDateWithinRange(date, range) {
  return isIsoDate(date) && date >= range.startDate && date <= range.endDate
}

export function isIsoDate(value) {
  if (!ISO_DATE_PATTERN.test(value)) {
    return false
  }

  const date = new Date(`${value}T00:00:00.000Z`)
  return date.toISOString().slice(0, 10) === value
}

export function addDays(dateKey, amount) {
  const date = new Date(`${dateKey}T00:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + amount)
  return date.toISOString().slice(0, 10)
}

export function getEventTypeLabel(value) {
  return EVENT_TYPES.find((eventType) => eventType.value === value)?.label ?? 'Evento'
}

export function sortReservationsByDate(reservations) {
  return [...reservations].sort((left, right) => {
    if (left.reservationDate === right.reservationDate) {
      return String(left.createdAt ?? '').localeCompare(String(right.createdAt ?? ''))
    }

    return left.reservationDate.localeCompare(right.reservationDate)
  })
}

export function maskNationalId(value) {
  const digits = normalizeNationalId(value)
  if (digits.length < 4) {
    return '****'
  }

  return `******${digits.slice(-4)}`
}

export function formatDisplayDate(dateKey) {
  if (!isIsoDate(dateKey)) {
    return dateKey
  }

  return new Intl.DateTimeFormat('es-EC', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${dateKey}T00:00:00.000Z`))
}

export function isValidEcuadorianCedula(value) {
  const digits = normalizeNationalId(value)

  if (!/^\d{10}$/.test(digits)) {
    return false
  }

  const province = Number(digits.slice(0, 2))
  const thirdDigit = Number(digits[2])

  if ((province < 1 || province > 24) && province !== 30) {
    return false
  }

  if (thirdDigit >= 6) {
    return false
  }

  let sum = 0
  for (let index = 0; index < 9; index += 1) {
    let digit = Number(digits[index])

    if (index % 2 === 0) {
      digit *= 2
      if (digit > 9) {
        digit -= 9
      }
    }

    sum += digit
  }

  const expected = (10 - (sum % 10)) % 10
  return expected === Number(digits[9])
}

function normalizeDate(value) {
  return normalizeText(value)
}

function normalizeText(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ')
}

function normalizeNationalId(value) {
  return String(value ?? '').replace(/\D/g, '')
}

function normalizePhone(value) {
  return normalizeText(value)
}

function countDigits(value) {
  return String(value ?? '').replace(/\D/g, '').length
}

function daysBetween(startDate, endDate) {
  const start = new Date(`${startDate}T00:00:00.000Z`)
  const end = new Date(`${endDate}T00:00:00.000Z`)
  return Math.round((end - start) / 86_400_000)
}

function createClientId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID()
  }

  return `reservation-${Date.now()}-${Math.random().toString(16).slice(2)}`
}
