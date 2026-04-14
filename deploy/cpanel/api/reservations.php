<?php
declare(strict_types=1);

require __DIR__ . '/support.php';

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $startDate = normalize_text($_GET['startDate'] ?? $_GET['from'] ?? '');
    $endDate = normalize_text($_GET['endDate'] ?? $_GET['to'] ?? '');
    $status = normalize_text($_GET['status'] ?? 'activas');

    if (!in_array($status, ['activas', 'pendiente', 'confirmada', 'cancelada', 'todas'], true)) {
        send_json(422, ['message' => 'Estado de reserva no valido.']);
    }

    if ($status !== 'activas' && $status !== 'confirmada') {
        require_admin();
    }

    if ($startDate !== '' || $endDate !== '') {
        $range = normalize_calendar_range([
            'startDate' => $startDate,
            'endDate' => $endDate,
        ]);

        if (isset($range['errors'])) {
            send_json(422, [
                'message' => $range['errors'][0],
                'errors' => $range['errors'],
            ]);
        }

        send_json(200, ['reservations' => list_reservations($range['startDate'], $range['endDate'], $status)]);
    }

    send_json(200, ['reservations' => list_reservations(null, null, $status)]);
}

if ($method === 'POST') {
    $payload = normalize_reservation_input(read_request_json());
    send_json(201, ['reservation' => create_reservation($payload)]);
}

method_not_allowed();
