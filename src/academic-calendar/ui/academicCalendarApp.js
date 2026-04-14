import {
  EVENT_TYPES,
  RESERVATION_STATUSES,
  addDays,
  defaultCalendarRange,
  formatDisplayDate,
  getEventTypeLabel,
  isDateReserved,
  isDateWithinRange,
  maskNationalId,
  sortReservationsByDate,
} from '../domain/reservationRules.js'
import { createAcademicCalendarWorkflow } from '../application/academicCalendarWorkflow.js'
import { animate, scroll, stagger } from 'motion'

const LOGO_IMAGE = `${import.meta.env.BASE_URL}catalinas-logo.png`
const INSTITUTION_NAME = 'Unidad Educativa Particular Catalinas'
const INSTITUTION_SUBTITLE = '«Rosa de Jesús Cordero»'
const STATUS = RESERVATION_STATUSES
const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

const monthFormatter = new Intl.DateTimeFormat('es-EC', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

const shortDateFormatter = new Intl.DateTimeFormat('es-EC', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

export function startAcademicCalendarApp(root, workflow = createAcademicCalendarWorkflow()) {
  if (!root) return

  const state = {
    calendarRange: defaultCalendarRange(),
    reservations: [],
    blockedDates: [],
    adminReservations: [],
    adminKey: sessionStorage.getItem('catalinas-admin-key') ?? '',
    adminReservationStatus: 'pendiente',
    selectedDate: '',
    visibleMonth: firstDayOfMonth(toIsoDate(new Date())),
    report: {
      startDate: '',
      endDate: '',
      total: 0,
      pending: 0,
      confirmed: 0,
      cancelled: 0,
      byEventType: [],
      reservations: [],
      csvUrl: '#',
    },
  }

  root.innerHTML = `
    <div class="loading-view" role="status" aria-live="polite">
      <div class="loading-spinner"></div>
      Cargando calendario académico…
    </div>
  `

  bootstrap()

  async function bootstrap() {
    renderAppShell(root)
    bindEvents(root)
    setupMotion(root)
    await refresh()
  }

  async function refresh() {
    try {
      const payload = await workflow.load()
      state.calendarRange = payload.calendarRange
      state.reservations = sortReservationsByDate(payload.reservations)
      state.blockedDates = payload.blockedDates ?? []

      if (!isDateWithinRange(state.selectedDate, state.calendarRange)) state.selectedDate = ''
      if (!isDateWithinRange(state.visibleMonth, state.calendarRange)) {
        state.visibleMonth = firstDayOfMonth(state.calendarRange.startDate)
      }

      syncRangeForm(root, state.calendarRange)
      syncReservationLimits(root, state.calendarRange)
      syncReportForm(root, state.calendarRange, state.report)
      syncAdminKey(root, state.adminKey)
      renderCalendar(root, state)
      renderReservations(root, state.reservations)
      renderBlockedDates(root, state.blockedDates)
      renderAdminReservations(root, state.adminReservations)
      renderReport(root, state.report, state.adminKey)
      setStatus(root, 'system', 'Calendario listo para reservar.', 'success')
    } catch {
      setStatus(root, 'system', 'No se pudo conectar con el servidor de reservas.', 'error')
    }
  }

  function bindEvents(container) {
    container.querySelector('[data-admin-key]').addEventListener('input', (event) => {
      state.adminKey = event.currentTarget.value.trim()
      sessionStorage.setItem('catalinas-admin-key', state.adminKey)
      updateAdminLinks(container, state.adminKey)
    })

    container.querySelector('[data-action="go-admin"]').addEventListener('click', () => {
      container.querySelector('[data-admin-panel]')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })

    container.querySelector('[data-action="prev-month"]').addEventListener('click', () => {
      state.visibleMonth = shiftMonth(state.visibleMonth, -1)
      renderCalendar(container, state)
    })

    container.querySelector('[data-action="next-month"]').addEventListener('click', () => {
      state.visibleMonth = shiftMonth(state.visibleMonth, 1)
      renderCalendar(container, state)
    })

    container.querySelector('[data-calendar-grid]').addEventListener('click', (event) => {
      const button = event.target.closest('[data-date]')
      if (!button || button.disabled) return

      state.selectedDate = button.dataset.date
      container.querySelector('[name="reservationDate"]').value = state.selectedDate
      renderCalendar(container, state)
      setStatus(container, 'reservation', `Fecha seleccionada: ${formatDisplayDate(state.selectedDate)}.`, 'success')

      // En móvil (workspace apilado) desplazar al formulario automáticamente
      if (window.matchMedia('(max-width: 1100px)').matches) {
        const form = container.querySelector('[data-reservation-form]')
        setTimeout(() => form.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80)
      }
    })

    container.querySelector('[data-range-form]').addEventListener('submit', async (event) => {
      event.preventDefault()
      const form = event.currentTarget
      const btn = form.querySelector('[type="submit"]')
      const payload = Object.fromEntries(new FormData(form))

      setButtonLoading(btn, true)
      setStatus(container, 'range', 'Actualizando periodo académico…', 'neutral')
      try {
        state.calendarRange = await workflow.updateCalendarRange(payload, state.adminKey)
        state.visibleMonth = firstDayOfMonth(state.calendarRange.startDate)
        state.selectedDate = ''
        syncReservationLimits(container, state.calendarRange)
        syncReportForm(container, state.calendarRange, state.report)
        renderCalendar(container, state)
        setStatus(container, 'range', 'Periodo académico actualizado.', 'success')
      } catch (error) {
        setStatus(container, 'range', messageFromError(error), 'error')
      } finally {
        setButtonLoading(btn, false)
      }
    })

    container.querySelector('[name="reservationDate"]').addEventListener('change', (event) => {
      const date = event.currentTarget.value

      if (!isDateWithinRange(date, state.calendarRange)) {
        state.selectedDate = ''
        setStatus(container, 'reservation', 'La fecha está fuera del periodo habilitado.', 'error')
        renderCalendar(container, state)
        return
      }

      if (isDateReserved(date, state.reservations)) {
        state.selectedDate = ''
        setStatus(container, 'reservation', 'Fecha ocupada. Elige otro día disponible.', 'error')
        renderCalendar(container, state)
        return
      }

      state.selectedDate = date
      state.visibleMonth = firstDayOfMonth(date)
      renderCalendar(container, state)
      setStatus(container, 'reservation', `Fecha seleccionada: ${formatDisplayDate(date)}.`, 'success')
    })

    container.querySelector('[data-reservation-form]').addEventListener('submit', async (event) => {
      event.preventDefault()
      const form = event.currentTarget
      const btn = form.querySelector('[type="submit"]')
      const payload = Object.fromEntries(new FormData(form))

      setButtonLoading(btn, true)
      setStatus(container, 'reservation', 'Guardando reserva…', 'neutral')
      try {
        await workflow.reserveDay(payload)
        form.reset()
        state.selectedDate = ''
        await refresh()
        setStatus(container, 'reservation', 'Solicitud registrada. Queda pendiente de aprobación administrativa.', 'success')
      } catch (error) {
        setStatus(container, 'reservation', messageFromError(error), 'error')
      } finally {
        setButtonLoading(btn, false)
      }
    })

    container.querySelector('[data-report-form]').addEventListener('submit', async (event) => {
      event.preventDefault()
      const form = event.currentTarget
      const btn = form.querySelector('[type="submit"]')
      const payload = Object.fromEntries(new FormData(form))

      if (!state.adminKey) {
        setStatus(container, 'report', 'Ingresa la clave administrativa para generar el reporte.', 'error')
        container.querySelector('[data-admin-key]').focus()
        return
      }

      setButtonLoading(btn, true)
      setStatus(container, 'report', 'Generando reporte…', 'neutral')
      try {
        const report = await workflow.getReservationsReport(payload, state.adminKey)
        state.report = {
          ...report,
          csvUrl: workflow.reservationsReportCsvUrl(payload, state.adminKey),
        }
        renderReport(container, state.report, state.adminKey)
        setStatus(container, 'report', `Reporte generado: ${report.total} reservas en el período.`, 'success')
      } catch (error) {
        setStatus(container, 'report', messageFromError(error), 'error')
      } finally {
        setButtonLoading(btn, false)
      }
    })

    container.querySelector('[data-block-form]').addEventListener('submit', async (event) => {
      event.preventDefault()
      const form = event.currentTarget
      const btn = form.querySelector('[type="submit"]')
      const payload = Object.fromEntries(new FormData(form))

      setButtonLoading(btn, true)
      setStatus(container, 'admin', 'Bloqueando fecha…', 'neutral')
      try {
        await workflow.blockDate(payload, state.adminKey)
        form.reset()
        const refreshed = await workflow.load()
        state.blockedDates = refreshed.blockedDates ?? []
        renderBlockedDates(container, state.blockedDates)
        renderCalendar(container, state)
        setStatus(container, 'admin', 'Fecha bloqueada correctamente.', 'success')
      } catch (error) {
        setStatus(container, 'admin', messageFromError(error), 'error')
      } finally {
        setButtonLoading(btn, false)
      }
    })

    container.querySelector('[data-blocked-list]').addEventListener('click', async (event) => {
      const button = event.target.closest('[data-unblock-id]')
      if (!button) return

      setStatus(container, 'admin', 'Liberando fecha…', 'neutral')
      try {
        await workflow.unblockDate(button.dataset.unblockId, state.adminKey)
        const refreshed = await workflow.load()
        state.blockedDates = refreshed.blockedDates ?? []
        renderBlockedDates(container, state.blockedDates)
        renderCalendar(container, state)
        setStatus(container, 'admin', 'Fecha liberada.', 'success')
      } catch (error) {
        setStatus(container, 'admin', messageFromError(error), 'error')
      }
    })

    container.querySelector('[data-action="load-admin-reservations"]').addEventListener('click', async (event) => {
      const btn = event.currentTarget
      const statusFilter = container.querySelector('[data-admin-status-filter]')?.value ?? 'todas'
      state.adminReservationStatus = statusFilter
      setButtonLoading(btn, true)
      setStatus(container, 'admin', 'Cargando solicitudes administrativas…', 'neutral')
      try {
        const payload = await workflow.listAllReservations(state.adminKey, statusFilter)
        state.adminReservations = payload.reservations
        renderAdminReservations(container, state.adminReservations)
        setStatus(container, 'admin', `${state.adminReservations.length} solicitudes cargadas.`, 'success')
      } catch (error) {
        setStatus(container, 'admin', messageFromError(error), 'error')
      } finally {
        setButtonLoading(btn, false)
      }
    })

    container.querySelector('[data-admin-reservations]').addEventListener('click', async (event) => {
      const approveButton = event.target.closest('[data-approve-id]')
      const cancelButton = event.target.closest('[data-cancel-id]')
      if (!approveButton && !cancelButton) return

      const reasonInput = container.querySelector('[name="cancelReason"]')
      const reason = reasonInput.value.trim() || 'Cancelada desde administración.'
      const statusFilter = container.querySelector('[data-admin-status-filter]')?.value ?? state.adminReservationStatus
      setStatus(container, 'admin', approveButton ? 'Aprobando reserva...' : 'Cancelando reserva...', 'neutral')
      try {
        if (approveButton) {
          await workflow.approveReservation({ id: approveButton.dataset.approveId }, state.adminKey)
        } else {
          await workflow.cancelReservation({ id: cancelButton.dataset.cancelId, reason }, state.adminKey)
        }
        const [adminPayload, refreshed] = await Promise.all([
          workflow.listAllReservations(state.adminKey, statusFilter),
          workflow.load(),
        ])
        state.adminReservations = adminPayload.reservations
        state.reservations = sortReservationsByDate(refreshed.reservations)
        state.blockedDates = refreshed.blockedDates ?? []
        renderAdminReservations(container, state.adminReservations)
        renderCalendar(container, state)
        renderReservations(container, state.reservations)
        setStatus(container, 'admin', approveButton ? 'Reserva aprobada correctamente.' : 'Reserva cancelada y fecha liberada.', 'success')
      } catch (error) {
        setStatus(container, 'admin', messageFromError(error), 'error')
      }
    })

    container.querySelector('[data-action="print-report"]')?.addEventListener('click', () => {
      window.print()
    })
  }
}

// ─── APP SHELL ───────────────────────────────────────────────────────────────

function renderAppShell(root) {
  root.innerHTML = `
    <main class="page-shell">

      <header class="app-header panel" role="banner">
        <div class="header-top">
          <img
            class="brand-logo"
            src="${LOGO_IMAGE}"
            alt="Escudo institucional ${INSTITUTION_NAME}"
          />
          <div class="brand-text">
            <span class="badge badge--teal brand-eyebrow">Reservas Académicas</span>
            <h1 class="brand-name">${INSTITUTION_NAME}</h1>
            <p class="brand-tagline">${INSTITUTION_SUBTITLE}</p>
          </div>
        </div>
        <div class="header-bottom">
          <p class="header-description">
            Sistema institucional de reservas de espacios y eventos académicos.
            Consulta la disponibilidad del calendario, registra tu solicitud y descarga
            reportes. <strong>Gestión administrativa protegida por clave.</strong>
          </p>
          <div class="admin-entry">
            <label class="field admin-key-field">
              <span>Clave administrativa</span>
              <input
                type="password"
                data-admin-key
                autocomplete="current-password"
                placeholder="Clave para admin"
              />
              <span class="field-hint">Necesaria para reportes y el panel de administración.</span>
            </label>
            <button class="secondary-button header-admin-link" type="button" data-action="go-admin">Ver solicitudes</button>
          </div>
        </div>
        <p class="status header-status" data-status="system" aria-live="polite"></p>
      </header>

      <section class="panel" aria-labelledby="range-title">
        <div class="section-heading">
          <div>
            <h2 id="range-title">Periodo habilitado</h2>
            <p class="helper-text">Define las fechas en las que el calendario acepta nuevas reservas.</p>
          </div>
        </div>
        <form class="range-form" data-range-form novalidate>
          <label class="field">
            <span>Fecha de inicio</span>
            <input type="date" name="startDate" required />
          </label>
          <label class="field">
            <span>Fecha de fin</span>
            <input type="date" name="endDate" required />
          </label>
          <button class="secondary-button" type="submit">Actualizar periodo</button>
        </form>
        <p class="status" data-status="range" aria-live="polite"></p>
      </section>

      <section class="workspace" aria-label="Calendario y formulario de reserva">

        <div class="panel calendar-panel" aria-labelledby="calendar-title">
          <div class="calendar-toolbar">
            <button class="calendar-nav" type="button" data-action="prev-month" aria-label="Mes anterior">‹</button>
            <h2 class="calendar-month-label" id="calendar-title" data-month-label></h2>
            <button class="calendar-nav" type="button" data-action="next-month" aria-label="Mes siguiente">›</button>
          </div>
          <div class="weekday-row" aria-hidden="true">
            ${WEEKDAYS.map((d) => `<span>${d}</span>`).join('')}
          </div>
          <div class="calendar-grid" data-calendar-grid role="grid" aria-label="Calendario de reservas"></div>
          <div class="legend" aria-label="Leyenda de estados">
            <span class="legend-item"><span class="legend-dot" aria-hidden="true"></span>Disponible</span>
            <span class="legend-item"><span class="legend-dot occupied" aria-hidden="true"></span>Ocupada</span>
            <span class="legend-item"><span class="legend-dot blocked" aria-hidden="true"></span>Bloqueada</span>
            <span class="legend-item"><span class="legend-dot out" aria-hidden="true"></span>Fuera de periodo</span>
          </div>
        </div>

        <form class="panel reservation-form" data-reservation-form novalidate aria-labelledby="reservation-title">
          <div class="reservation-form-body">
            <div class="section-heading section-heading--flush">
              <div>
                <h2 id="reservation-title">Registrar reserva</h2>
                <p class="helper-text">Completa los datos y envía tu solicitud para revisión administrativa.</p>
              </div>
            </div>
            <hr class="section-divider" />
            <div class="field-grid">
              <label class="field field-full">
                <span>Día de reserva</span>
                <input type="date" name="reservationDate" required />
              </label>
              <label class="field">
                <span>Tipo de evento</span>
                <select name="eventType" required>
                  <option value="">Selecciona…</option>
                  ${EVENT_TYPES.map((t) => `<option value="${t.value}">${t.label}</option>`).join('')}
                </select>
              </label>
              <label class="field">
                <span>Nombre del evento</span>
                <input type="text" name="eventName" minlength="3" maxlength="80" required />
              </label>
              <label class="field">
                <span>Espacio solicitado</span>
                <input type="text" name="spaceName" minlength="3" maxlength="120" required placeholder="Auditorio, cancha, aula..." />
              </label>
              <label class="field">
                <span>Apellidos</span>
                <input type="text" name="lastNames" minlength="2" maxlength="80" autocomplete="family-name" required />
              </label>
              <label class="field">
                <span>Nombres</span>
                <input type="text" name="firstNames" minlength="2" maxlength="80" autocomplete="given-name" required />
              </label>
              <label class="field">
                <span>Número de cédula</span>
                <input type="text" name="nationalId" inputmode="numeric" minlength="10" maxlength="10" autocomplete="off" required placeholder="10 dígitos" />
              </label>
              <label class="field">
                <span>Correo electrónico</span>
                <input type="email" name="email" maxlength="120" autocomplete="email" required />
              </label>
              <label class="field field-full">
                <span>Dirección</span>
                <input type="text" name="address" minlength="5" maxlength="160" autocomplete="street-address" required />
              </label>
              <label class="field">
                <span>Teléfono</span>
                <input type="tel" name="phone" minlength="7" maxlength="24" autocomplete="tel" required placeholder="Ej: 0991234567" />
              </label>
              <label class="field">
                <span>Observación <em class="field-optional">(opcional)</em></span>
                <input type="text" name="notes" maxlength="140" />
              </label>
            </div>
            <div class="form-actions">
              <button class="primary-button" type="submit">Enviar solicitud</button>
              <span class="selected-date-label" data-selected-date></span>
            </div>
          </div>
          <p class="status" data-status="reservation" aria-live="polite"></p>
        </form>
      </section>

      <section class="panel" aria-labelledby="reservations-title">
        <div class="section-heading">
          <div>
            <h2 id="reservations-title">Reservas confirmadas</h2>
            <p class="helper-text">Los días con reserva pendiente o confirmada no aceptan nuevas solicitudes.</p>
          </div>
        </div>
        <div class="reservation-list" data-reservation-list></div>
      </section>

      <section class="panel" aria-labelledby="report-title">
        <div class="print-header">
          <img class="print-logo" src="${LOGO_IMAGE}" alt="${INSTITUTION_NAME}" />
          <div>
            <p class="print-school-name">${INSTITUTION_NAME} ${INSTITUTION_SUBTITLE}</p>
            <p class="print-report-title">Reporte de Reservas Académicas</p>
          </div>
        </div>
        <div class="section-heading">
          <div>
            <h2 id="report-title">Reporte por período</h2>
            <p class="helper-text">Requiere clave administrativa. Consulta y descarga el historial de reservas.</p>
          </div>
        </div>
        <form class="report-form" data-report-form novalidate>
          <label class="field">
            <span>Desde</span>
            <input type="date" name="startDate" required />
          </label>
          <label class="field">
            <span>Hasta</span>
            <input type="date" name="endDate" required />
          </label>
          <button class="secondary-button" type="submit">Generar reporte</button>
          <a class="download-link" href="#" data-report-download aria-disabled="true">↓ Descargar CSV</a>
        </form>
        <p class="status" data-status="report" aria-live="polite"></p>
        <div class="report-metrics" data-report-summary></div>
        <div class="report-table-wrap">
          <table class="report-table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Tipo · Evento</th>
                <th>Espacio</th>
                <th>Apellidos y Nombres</th>
                <th>Cédula</th>
                <th>Contacto</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody data-report-rows></tbody>
          </table>
        </div>
        <div class="report-actions">
          <button class="secondary-button" type="button" data-action="print-report">Imprimir / guardar PDF</button>
        </div>
      </section>

      <section class="panel admin-panel" aria-labelledby="admin-title" data-admin-panel>
        <div class="section-heading">
          <div>
            <h2 id="admin-title">Solicitudes administrativas</h2>
            <p class="helper-text">Revisa solicitudes pendientes, aprueba reservas, cancela registros y bloquea fechas.</p>
          </div>
          <a class="download-link" href="#" data-backup-download aria-disabled="true">↓ Respaldo JSON</a>
        </div>
        <div class="admin-requests-heading">
          <div>
            <h3>Solicitudes de reserva</h3>
            <p class="helper-text">Ingresa la clave administrativa y carga las solicitudes pendientes.</p>
          </div>
        </div>
        <div class="admin-tools">
          <label class="field">
            <span>Estado</span>
            <select data-admin-status-filter>
              <option value="pendiente">Pendientes</option>
              <option value="todas">Todas</option>
              <option value="confirmada">Confirmadas</option>
              <option value="cancelada">Canceladas</option>
            </select>
          </label>
          <label class="field">
            <span>Motivo de cancelación</span>
            <input type="text" name="cancelReason" maxlength="180" placeholder="Cambio de programación o solicitud del responsable" />
          </label>
          <button class="secondary-button" type="button" data-action="load-admin-reservations">
            Ver solicitudes
          </button>
        </div>
        <div class="admin-reservations" data-admin-reservations></div>
        <p class="status" data-status="admin" aria-live="polite"></p>
        <div class="admin-layout">
          <div class="admin-sub-panel">
            <h3>Bloquear fecha</h3>
            <form class="admin-block-form" data-block-form novalidate>
              <label class="field">
                <span>Fecha</span>
                <input type="date" name="blockedDate" required />
              </label>
              <label class="field">
                <span>Motivo</span>
                <input type="text" name="reason" minlength="3" maxlength="180" placeholder="Feriado, mantenimiento, jornada interna…" required />
              </label>
              <button class="secondary-button" type="submit">Bloquear fecha</button>
            </form>
          </div>
          <div class="admin-sub-panel">
            <h3>Fechas bloqueadas</h3>
            <div class="blocked-list" data-blocked-list></div>
          </div>
        </div>
      </section>

      <footer class="app-footer">
        <p><strong>${INSTITUTION_NAME}</strong> ${INSTITUTION_SUBTITLE}</p>
        <p>Sistema de Reservas Académicas · Respaldo en MySQL · Acceso administrativo protegido</p>
      </footer>
    </main>
  `
}

// ─── SYNC ────────────────────────────────────────────────────────────────────

function syncRangeForm(root, range) {
  const form = root.querySelector('[data-range-form]')
  form.querySelector('[name="startDate"]').value = range.startDate
  form.querySelector('[name="endDate"]').value = range.endDate
}

function syncReservationLimits(root, range) {
  const dateInput = root.querySelector('[name="reservationDate"]')
  dateInput.min = range.startDate
  dateInput.max = range.endDate

  const blockedInput = root.querySelector('[name="blockedDate"]')
  if (blockedInput) {
    blockedInput.min = range.startDate
    blockedInput.max = range.endDate
  }
}

function syncReportForm(root, range, report) {
  const form = root.querySelector('[data-report-form]')
  const startInput = form.querySelector('[name="startDate"]')
  const endInput = form.querySelector('[name="endDate"]')

  startInput.min = range.startDate
  startInput.max = range.endDate
  endInput.min = range.startDate
  endInput.max = range.endDate
  startInput.value = report.startDate || range.startDate
  endInput.value = report.endDate || range.endDate
}

function syncAdminKey(root, adminKey) {
  const input = root.querySelector('[data-admin-key]')
  if (input) input.value = adminKey
  updateAdminLinks(root, adminKey)
}

function updateAdminLinks(root, adminKey) {
  const BASE = import.meta.env.BASE_URL.replace(/\/$/, '')
  const backup = root.querySelector('[data-backup-download]')
  if (backup) {
    const query = new URLSearchParams({ adminKey: adminKey ?? '' })
    backup.href = `${BASE}/api/admin/backup?${query.toString()}`
    backup.setAttribute('aria-disabled', adminKey ? 'false' : 'true')
  }
}

// ─── RENDER ──────────────────────────────────────────────────────────────────

function renderCalendar(root, state) {
  const grid = root.querySelector('[data-calendar-grid]')
  const monthLabel = root.querySelector('[data-month-label]')
  const selectedDateLabel = root.querySelector('[data-selected-date]')
  const monthDays = buildMonthGrid(state.visibleMonth)
  const visibleMonthNumber = monthNumber(state.visibleMonth)

  monthLabel.textContent = monthFormatter.format(new Date(`${state.visibleMonth}T00:00:00.000Z`))
  selectedDateLabel.textContent = state.selectedDate ? formatDisplayDate(state.selectedDate) : ''
  grid.replaceChildren()

  for (const date of monthDays) {
    const isOutsideMonth = monthNumber(date) !== visibleMonthNumber
    const isReserved = isDateReserved(date, state.reservations)
    const blocked = getBlockedDate(date, state.blockedDates)
    const isInRange = isDateWithinRange(date, state.calendarRange)
    const isSelected = date === state.selectedDate
    const stateLabel = getDayStateLabel({ isReserved, isInRange, blocked })

    const button = document.createElement('button')
    button.type = 'button'
    button.className = [
      'day-button',
      isOutsideMonth ? 'is-muted' : '',
      isReserved ? 'is-occupied' : '',
      blocked ? 'is-blocked' : '',
      isInRange && !isReserved && !blocked ? 'is-available' : '',
      isSelected ? 'is-selected' : '',
    ].filter(Boolean).join(' ')
    button.dataset.date = date
    button.disabled = !isInRange || isReserved || !!blocked
    button.setAttribute('aria-label', `${formatDisplayDate(date)}. ${stateLabel}${blocked ? `. ${blocked.reason}` : ''}`)
    button.setAttribute('role', 'gridcell')

    const number = document.createElement('span')
    number.className = 'day-number'
    number.textContent = String(Number(date.slice(-2)))

    const status = document.createElement('span')
    status.className = 'day-state'
    status.textContent = stateLabel

    button.append(number, status)
    grid.append(button)
  }
}

function renderReservations(root, reservations) {
  const list = root.querySelector('[data-reservation-list]')
  list.replaceChildren()
  const confirmedReservations = reservations.filter((reservation) => (reservation.status ?? STATUS.CONFIRMED) === STATUS.CONFIRMED)

  if (confirmedReservations.length === 0) {
    list.append(createEmpty('Aún no hay reservas confirmadas en el periodo actual.'))
    return
  }

  for (const r of confirmedReservations) {
    const item = document.createElement('article')
    item.className = 'reservation-item'

    const date = document.createElement('p')
    date.className = 'reservation-date'
    date.textContent = formatDisplayDate(r.reservationDate)

    const typeBadge = document.createElement('span')
    typeBadge.className = 'badge badge--teal'
    typeBadge.style.fontSize = '0.72rem'
    typeBadge.textContent = getEventTypeLabel(r.eventType)

    const title = document.createElement('h3')
    title.textContent = r.eventName

    const person = document.createElement('p')
    person.className = 'reservation-meta'
    person.textContent = `${r.lastNames} ${r.firstNames}`

    const meta = document.createElement('p')
    meta.className = 'reservation-meta'
    meta.textContent = `${r.spaceName ?? 'Por definir'} · Cédula ···${maskNationalId(r.nationalId).slice(-4)}`

    item.append(date, typeBadge, title, person, meta)
    list.append(item)
  }
}

function renderBlockedDates(root, blockedDates) {
  const list = root.querySelector('[data-blocked-list]')
  if (!list) return
  list.replaceChildren()

  if (blockedDates.length === 0) {
    list.append(createEmpty('No hay fechas bloqueadas.'))
    return
  }

  for (const item of blockedDates) {
    const row = document.createElement('article')
    row.className = 'blocked-item'

    const copy = document.createElement('div')
    copy.className = 'blocked-item-copy'

    const date = document.createElement('span')
    date.className = 'blocked-date-label'
    date.textContent = formatShortDate(item.blockedDate)

    const reason = document.createElement('span')
    reason.className = 'blocked-reason'
    reason.textContent = item.reason

    copy.append(date, reason)

    const btn = document.createElement('button')
    btn.className = 'text-button danger'
    btn.type = 'button'
    btn.dataset.unblockId = item.id
    btn.textContent = 'Liberar'

    row.append(copy, btn)
    list.append(row)
  }
}

function renderAdminReservations(root, reservations) {
  const list = root.querySelector('[data-admin-reservations]')
  if (!list) return
  list.replaceChildren()

  if (reservations.length === 0) {
    list.append(createEmpty('Ingresa la clave administrativa y presiona Ver solicitudes para cargar las reservas pendientes.'))
    return
  }

  for (const r of reservations) {
    const item = document.createElement('article')
    item.className = `admin-reservation-item is-${r.status ?? STATUS.CONFIRMED}`

    const copy = document.createElement('div')
    copy.className = 'admin-reservation-copy'

    const dateName = document.createElement('span')
    dateName.className = 'admin-reservation-date'
    dateName.textContent = `${formatShortDate(r.reservationDate)} · ${r.eventName}`

    const person = document.createElement('span')
    person.className = 'admin-reservation-meta'
    person.textContent = `${r.lastNames} ${r.firstNames} · ${getEventTypeLabel(r.eventType)} · ${r.spaceName ?? 'Por definir'}`

    const contact = document.createElement('span')
    contact.className = 'admin-reservation-meta'
    contact.textContent = `${r.email} · ${r.phone}`

    copy.append(dateName, person, contact)
    item.append(copy)

    const actions = document.createElement('div')
    actions.className = 'admin-reservation-actions'

    const badge = document.createElement('span')
    badge.className = `badge ${statusBadgeClass(r.status)}`
    badge.textContent = statusLabel(r.status)
    actions.append(badge)

    if (r.status === STATUS.PENDING) {
      const approve = document.createElement('button')
      approve.className = 'text-button'
      approve.type = 'button'
      approve.dataset.approveId = r.id
      approve.textContent = 'Aprobar'
      actions.append(approve)
    }

    if (r.status === STATUS.PENDING || r.status === STATUS.CONFIRMED) {
      const cancel = document.createElement('button')
      cancel.className = 'text-button danger'
      cancel.type = 'button'
      cancel.dataset.cancelId = r.id
      cancel.textContent = 'Cancelar'
      actions.append(cancel)
    }

    item.append(actions)

    list.append(item)
  }
}

function renderReport(root, report, adminKey) {
  const summary = root.querySelector('[data-report-summary]')
  const rows = root.querySelector('[data-report-rows]')
  const download = root.querySelector('[data-report-download]')

  summary.replaceChildren()
  rows.replaceChildren()
  download.href = report.csvUrl || '#'
  download.setAttribute('aria-disabled', report.reservations.length === 0 ? 'true' : 'false')
  updateAdminLinks(root, adminKey)

  const metrics = [
    { label: 'Total reservas',  value: report.total,                    cls: '' },
    { label: 'Pendientes',      value: report.pending ?? 0,              cls: 'is-pending' },
    { label: 'Confirmadas',     value: report.confirmed ?? report.total, cls: 'is-confirmed' },
    { label: 'Canceladas',      value: report.cancelled ?? 0,            cls: 'is-cancelled' },
  ]
  for (const m of metrics) summary.append(createMetricCard(m.label, m.value, m.cls))
  for (const t of report.byEventType) summary.append(createMetricCard(t.label, t.total, ''))

  if (report.reservations.length === 0) {
    const row = document.createElement('tr')
    const cell = document.createElement('td')
    cell.colSpan = 7
    cell.className = 'report-table-empty'
    cell.textContent = 'No hay reservas en el rango seleccionado.'
    row.append(cell)
    rows.append(row)
    return
  }

  for (const r of report.reservations) {
    const row = document.createElement('tr')
    const isCancelled = r.status === STATUS.CANCELLED

    const cellDefs = [
      { text: formatShortDate(r.reservationDate), cls: '' },
      { text: `${getEventTypeLabel(r.eventType)} · ${r.eventName}`, cls: '' },
      { text: r.spaceName ?? 'Por definir', cls: '' },
      { text: `${r.lastNames} ${r.firstNames}`, cls: '' },
      { text: r.nationalId, cls: '' },
      { text: `${r.email}\n${r.phone}`, cls: 'report-cell-contact' },
      { text: statusLabel(r.status), cls: isCancelled ? 'report-cell-cancelled' : '' },
    ]

    for (const { text, cls } of cellDefs) {
      const td = document.createElement('td')
      td.textContent = text
      if (cls) td.className = cls
      row.append(td)
    }

    rows.append(row)
  }
}

// ─── HELPERS ─────────────────────────────────────────────────────────────────

function createMetricCard(label, value, valueClass) {
  const card = document.createElement('article')
  card.className = 'report-metric'

  const lbl = document.createElement('span')
  lbl.className = 'report-metric-label'
  lbl.textContent = label

  const val = document.createElement('strong')
  val.className = `report-metric-value ${valueClass}`.trim()
  val.textContent = String(value)

  card.append(lbl, val)
  return card
}

function createEmpty(message) {
  const el = document.createElement('p')
  el.className = 'empty-state'
  el.textContent = message
  return el
}

function statusLabel(status) {
  return {
    [STATUS.PENDING]: 'Pendiente',
    [STATUS.CONFIRMED]: 'Confirmada',
    [STATUS.CANCELLED]: 'Cancelada',
  }[status] ?? 'Pendiente'
}

function statusBadgeClass(status) {
  return {
    [STATUS.PENDING]: 'badge--amber',
    [STATUS.CONFIRMED]: 'badge--green',
    [STATUS.CANCELLED]: 'badge--coral',
  }[status] ?? 'badge--amber'
}

function getDayStateLabel({ isReserved, isInRange, blocked }) {
  if (!isInRange) return 'Fuera'
  if (blocked) return 'Bloqueada'
  if (isReserved) return 'Ocupada'
  return 'Libre'
}

function getBlockedDate(date, blockedDates) {
  return blockedDates.find((item) => item.blockedDate === date)
}

function setStatus(root, key, message, tone = 'neutral') {
  const element = root.querySelector(`[data-status="${key}"]`)
  if (!element) return
  element.textContent = message
  element.dataset.tone = tone
}

function messageFromError(error) {
  if (error?.details?.errors?.length > 0) return error.details.errors.join(' ')
  return error?.message ?? 'No se pudo completar la acción.'
}

function setButtonLoading(button, loading) {
  if (!button) return
  if (loading) {
    button.dataset.loading = ''
    button.dataset.originalText = button.textContent
    button.textContent = 'Procesando…'
  } else {
    delete button.dataset.loading
    if (button.dataset.originalText) {
      button.textContent = button.dataset.originalText
      delete button.dataset.originalText
    }
  }
}

function formatShortDate(dateKey) {
  if (!dateKey || typeof dateKey !== 'string' || dateKey.length < 10) return dateKey
  try {
    return shortDateFormatter.format(new Date(`${dateKey.slice(0, 10)}T00:00:00.000Z`))
  } catch {
    return dateKey
  }
}

function buildMonthGrid(monthStart) {
  const first = new Date(`${monthStart}T00:00:00.000Z`)
  const mondayOffset = (first.getUTCDay() + 6) % 7
  const start = addDays(monthStart, -mondayOffset)
  const days = []
  for (let i = 0; i < 42; i++) days.push(addDays(start, i))
  return days
}

function firstDayOfMonth(dateKey) {
  return `${dateKey.slice(0, 8)}01`
}

function shiftMonth(dateKey, amount) {
  const date = new Date(`${dateKey}T00:00:00.000Z`)
  date.setUTCMonth(date.getUTCMonth() + amount, 1)
  return date.toISOString().slice(0, 10)
}

function monthNumber(dateKey) {
  return Number(dateKey.slice(5, 7))
}

function toIsoDate(date) {
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
    .toISOString()
    .slice(0, 10)
}

function setupMotion(root) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

  animate(
    root.querySelectorAll('.app-header, .panel'),
    { opacity: [0, 1], y: [20, 0] },
    { duration: 0.5, delay: stagger(0.06), ease: 'ease-out' },
  )

  for (const panel of root.querySelectorAll('.calendar-panel, .reservation-form')) {
    scroll(
      animate(panel, { opacity: [0.4, 1], y: [18, 0] }, { ease: 'ease-out' }),
      { target: panel, offset: ['start end', 'start 72%'] },
    )
  }
}
