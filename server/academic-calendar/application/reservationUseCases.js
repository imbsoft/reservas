import {
  createReservation,
  getEventTypeLabel,
  normalizeCalendarRange,
  sortReservationsByDate,
} from '../../../src/academic-calendar/domain/reservationRules.js'

export class AcademicCalendarUseCases {
  constructor({ reservationRepository, calendarRangeRepository }) {
    this.reservationRepository = reservationRepository
    this.calendarRangeRepository = calendarRangeRepository
  }

  async listReservations(status = 'activas') {
    const reservations = await this.reservationRepository.list()
    return sortReservationsByDate(filterReservationsByStatus(reservations, status))
  }

  async createReservation(payload) {
    return this.reservationRepository.createExclusive(async (currentReservations) => {
      const calendarRange = await this.calendarRangeRepository.get()
      const reservation = createReservation(payload, {
        calendarRange,
        existingReservations: filterReservationsByStatus(currentReservations, 'activas'),
      })

      return {
        value: reservation,
        reservations: sortReservationsByDate([...currentReservations, reservation]),
      }
    })
  }

  async approveReservation(id) {
    return this.reservationRepository.createExclusive(async (currentReservations) => {
      const reservations = currentReservations.map((reservation) =>
        reservation.id === id && reservation.status === 'pendiente'
          ? { ...reservation, status: 'confirmada', updatedAt: new Date().toISOString() }
          : reservation,
      )
      const value = reservations.find((reservation) => reservation.id === id)
      if (!value || value.status !== 'confirmada') {
        const error = new Error('No se encontro una reserva pendiente para aprobar.')
        error.statusCode = 404
        throw error
      }
      return { value, reservations: sortReservationsByDate(reservations) }
    })
  }

  async cancelReservation({ id, reason = 'Cancelada desde el panel administrativo.' }) {
    return this.reservationRepository.createExclusive(async (currentReservations) => {
      const now = new Date().toISOString()
      const reservations = currentReservations.map((reservation) =>
        reservation.id === id && ['pendiente', 'confirmada'].includes(reservation.status ?? 'confirmada')
          ? { ...reservation, status: 'cancelada', cancelReason: reason, canceledAt: now, updatedAt: now }
          : reservation,
      )
      const value = reservations.find((reservation) => reservation.id === id)
      if (!value || value.status !== 'cancelada') {
        const error = new Error('No se encontro una reserva activa para cancelar.')
        error.statusCode = 404
        throw error
      }
      return { value, reservations: sortReservationsByDate(reservations) }
    })
  }

  async getCalendarRange() {
    return this.calendarRangeRepository.get()
  }

  async updateCalendarRange(payload) {
    return this.calendarRangeRepository.save(payload)
  }

  async getReservationsReport(payload) {
    const range = normalizeCalendarRange(payload)
    const reservations = (await this.listReservations('todas')).filter(
      (reservation) =>
        reservation.reservationDate >= range.startDate &&
        reservation.reservationDate <= range.endDate,
    )
    const byEventType = new Map()

    for (const reservation of reservations) {
      const current = byEventType.get(reservation.eventType) ?? {
        eventType: reservation.eventType,
        label: getEventTypeLabel(reservation.eventType),
        total: 0,
      }
      current.total += 1
      byEventType.set(reservation.eventType, current)
    }

    return {
      startDate: range.startDate,
      endDate: range.endDate,
      total: reservations.length,
      pending: reservations.filter((reservation) => reservation.status === 'pendiente').length,
      confirmed: reservations.filter((reservation) => reservation.status === 'confirmada').length,
      cancelled: reservations.filter((reservation) => reservation.status === 'cancelada').length,
      byEventType: [...byEventType.values()],
      reservations,
    }
  }
}

function filterReservationsByStatus(reservations, status) {
  if (status === 'todas') return reservations
  if (status === 'activas') {
    return reservations.filter((reservation) => ['pendiente', 'confirmada'].includes(reservation.status ?? 'confirmada'))
  }
  return reservations.filter((reservation) => (reservation.status ?? 'confirmada') === status)
}
