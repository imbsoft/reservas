export class ApiError extends Error {
  constructor(message, status, details = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.details = details
  }
}

const API_BASE = import.meta.env.BASE_URL.replace(/\/$/, '') + '/api'

export const reservationApi = {
  async getCalendarRange() {
    return request(`${API_BASE}/calendar-range`)
  },

  async updateCalendarRange(range, adminKey = '') {
    return request(`${API_BASE}/calendar-range`, {
      method: 'PUT',
      headers: adminHeaders(adminKey),
      body: JSON.stringify(range),
    })
  },

  async listReservations(options = {}) {
    const query = new URLSearchParams()
    if (options.status) query.set('status', options.status)
    if (options.adminKey) query.set('adminKey', options.adminKey)
    const path = query.toString() ? `${API_BASE}/reservations?${query.toString()}` : `${API_BASE}/reservations`
    return request(path)
  },

  async createReservation(payload) {
    return request(`${API_BASE}/reservations`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  async getReservationsReport(range, adminKey = '') {
    const query = new URLSearchParams({
      startDate: range.startDate,
      endDate: range.endDate,
      adminKey,
    })
    return request(`${API_BASE}/reports/reservations?${query.toString()}`)
  },

  reservationsReportCsvUrl(range, adminKey = '') {
    const query = new URLSearchParams({
      startDate: range.startDate,
      endDate: range.endDate,
      format: 'csv',
      adminKey,
    })
    return `${API_BASE}/reports/reservations?${query.toString()}`
  },

  async listBlockedDates() {
    return request(`${API_BASE}/blocked-dates`)
  },

  async blockDate(payload, adminKey = '') {
    return request(`${API_BASE}/blocked-dates`, {
      method: 'POST',
      headers: adminHeaders(adminKey),
      body: JSON.stringify(payload),
    })
  },

  async unblockDate(id, adminKey = '') {
    const query = new URLSearchParams({ id: String(id), adminKey })
    return request(`${API_BASE}/blocked-dates?${query.toString()}`, {
      method: 'DELETE',
    })
  },

  async cancelReservation(payload, adminKey = '') {
    return request(`${API_BASE}/reservations/cancel`, {
      method: 'POST',
      headers: adminHeaders(adminKey),
      body: JSON.stringify(payload),
    })
  },

  async approveReservation(payload, adminKey = '') {
    return request(`${API_BASE}/reservations/approve`, {
      method: 'POST',
      headers: adminHeaders(adminKey),
      body: JSON.stringify(payload),
    })
  },

  backupUrl(adminKey = '') {
    const query = new URLSearchParams({ adminKey })
    return `${API_BASE}/admin/backup?${query.toString()}`
  },
}

async function request(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  })

  const payload = await response.json().catch(() => ({}))

  if (!response.ok) {
    const message = payload.message ?? 'No se pudo completar la solicitud.'
    throw new ApiError(message, response.status, payload)
  }

  return payload
}

function adminHeaders(adminKey) {
  return adminKey ? { 'X-Admin-Key': adminKey } : {}
}
