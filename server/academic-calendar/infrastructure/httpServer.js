import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'
import {
  ReservationConflictError,
  ReservationValidationError,
} from '../../../src/academic-calendar/domain/reservationRules.js'

const CONTENT_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
}

export function createHttpServer({ createServer, useCases, staticRoot }) {
  const root = resolve(staticRoot)

  return createServer(async (request, response) => {
    response.setHeader('Access-Control-Allow-Origin', '*')
    response.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    response.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,OPTIONS')

    if (request.method === 'OPTIONS') {
      response.writeHead(204)
      response.end()
      return
    }

    try {
      const url = new URL(request.url, 'http://localhost')

      if (url.pathname.startsWith('/api/')) {
        await handleApiRequest(request, response, url, useCases)
        return
      }

      await serveStaticFile(response, root, url.pathname)
    } catch (error) {
      writeError(response, error)
    }
  })
}

async function handleApiRequest(request, response, url, useCases) {
  if (request.method === 'GET' && url.pathname === '/api/health') {
    writeJson(response, 200, { ok: true })
    return
  }

  if (request.method === 'GET' && url.pathname === '/api/calendar-range') {
    writeJson(response, 200, await useCases.getCalendarRange())
    return
  }

  if (request.method === 'PUT' && url.pathname === '/api/calendar-range') {
    const payload = await readJsonBody(request)
    writeJson(response, 200, await useCases.updateCalendarRange(payload))
    return
  }

  if (request.method === 'GET' && url.pathname === '/api/reservations') {
    writeJson(response, 200, { reservations: await useCases.listReservations(url.searchParams.get('status') ?? 'activas') })
    return
  }

  if (request.method === 'GET' && url.pathname === '/api/reports/reservations') {
    const report = await useCases.getReservationsReport({
      startDate: url.searchParams.get('startDate') ?? url.searchParams.get('from'),
      endDate: url.searchParams.get('endDate') ?? url.searchParams.get('to'),
    })

    if (url.searchParams.get('format') === 'csv') {
      writeCsv(response, report)
      return
    }

    writeJson(response, 200, report)
    return
  }

  if (request.method === 'POST' && url.pathname === '/api/reservations') {
    const payload = await readJsonBody(request)
    writeJson(response, 201, { reservation: await useCases.createReservation(payload) })
    return
  }

  if (request.method === 'POST' && url.pathname === '/api/reservations/approve') {
    const payload = await readJsonBody(request)
    writeJson(response, 200, { reservation: await useCases.approveReservation(payload.id) })
    return
  }

  if (request.method === 'POST' && url.pathname === '/api/reservations/cancel') {
    const payload = await readJsonBody(request)
    writeJson(response, 200, { reservation: await useCases.cancelReservation(payload) })
    return
  }

  writeJson(response, 404, { message: 'Ruta no encontrada.' })
}

async function readJsonBody(request) {
  let raw = ''

  for await (const chunk of request) {
    raw += chunk
    if (raw.length > 64_000) {
      const error = new Error('La solicitud es demasiado grande.')
      error.statusCode = 413
      throw error
    }
  }

  if (!raw) {
    return {}
  }

  try {
    return JSON.parse(raw)
  } catch {
    const error = new Error('El cuerpo de la solicitud no es JSON válido.')
    error.statusCode = 400
    throw error
  }
}

async function serveStaticFile(response, root, pathname) {
  const decodedPath = decodeURIComponent(pathname)
  const requestedPath = decodedPath === '/' ? '/index.html' : decodedPath
  const filePath = resolve(join(root, requestedPath))

  if (!filePath.startsWith(root)) {
    writeJson(response, 403, { message: 'Acceso denegado.' })
    return
  }

  try {
    const fileStat = await stat(filePath)
    if (fileStat.isFile()) {
      streamFile(response, filePath)
      return
    }
  } catch {
    const indexFile = join(root, 'index.html')
    await stat(indexFile)
    streamFile(response, indexFile)
    return
  }

  writeJson(response, 404, { message: 'Archivo no encontrado.' })
}

function streamFile(response, filePath) {
  response.writeHead(200, {
    'Content-Type': CONTENT_TYPES[extname(filePath)] ?? 'application/octet-stream',
  })
  createReadStream(filePath).pipe(response)
}

function writeJson(response, statusCode, payload) {
  response.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' })
  response.end(JSON.stringify(payload))
}

function writeCsv(response, report) {
  const header = [
    'Fecha',
    'Tipo de evento',
    'Nombre del evento',
    'Espacio',
    'Apellidos',
    'Nombres',
    'Cedula',
    'Correo',
    'Direccion',
    'Telefono',
    'Observacion',
    'Estado',
    'Creado',
  ]
  const rows = report.reservations.map((reservation) => [
    reservation.reservationDate,
    reservation.eventType,
    reservation.eventName,
    reservation.spaceName ?? '',
    reservation.lastNames,
    reservation.firstNames,
    reservation.nationalId,
    reservation.email,
    reservation.address,
    reservation.phone,
    reservation.notes ?? '',
    reservation.status ?? 'pendiente',
    reservation.createdAt,
  ])
  const csv = [header, ...rows]
    .map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(','))
    .join('\n')

  response.writeHead(200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="reporte-reservas-${report.startDate}-${report.endDate}.csv"`,
  })
  response.end(`\uFEFF${csv}\n`)
}

function writeError(response, error) {
  if (error instanceof ReservationConflictError) {
    writeJson(response, error.statusCode, {
      message: 'Reserva ocupada. Elige otro día disponible.',
      date: error.date,
    })
    return
  }

  if (error instanceof ReservationValidationError) {
    writeJson(response, error.statusCode, {
      message: error.messages[0],
      errors: error.messages,
    })
    return
  }

  writeJson(response, error.statusCode ?? 500, {
    message: error.statusCode ? error.message : 'Error interno del servidor.',
  })
}
