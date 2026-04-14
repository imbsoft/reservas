import { reservationApi } from '../infrastructure/reservationApi.js'

export function createAcademicCalendarWorkflow(api = reservationApi) {
  return {
    async load() {
      const [calendarRange, reservationsPayload, blockedDatesPayload] = await Promise.all([
        api.getCalendarRange(),
        api.listReservations(),
        api.listBlockedDates().catch(() => ({ blockedDates: [] })),
      ])

      return {
        calendarRange,
        reservations: reservationsPayload.reservations,
        blockedDates: blockedDatesPayload.blockedDates,
      }
    },

    async reserveDay(payload) {
      return api.createReservation(payload)
    },

    async updateCalendarRange(range, adminKey) {
      return api.updateCalendarRange(range, adminKey)
    },

    async getReservationsReport(range, adminKey) {
      return api.getReservationsReport(range, adminKey)
    },

    reservationsReportCsvUrl(range, adminKey) {
      return api.reservationsReportCsvUrl(range, adminKey)
    },

    async listAllReservations(adminKey, status = 'todas') {
      return api.listReservations({ status, adminKey })
    },

    async blockDate(payload, adminKey) {
      return api.blockDate(payload, adminKey)
    },

    async unblockDate(id, adminKey) {
      return api.unblockDate(id, adminKey)
    },

    async cancelReservation(payload, adminKey) {
      return api.cancelReservation(payload, adminKey)
    },

    async approveReservation(payload, adminKey) {
      return api.approveReservation(payload, adminKey)
    },

    backupUrl(adminKey) {
      return api.backupUrl(adminKey)
    },
  }
}
