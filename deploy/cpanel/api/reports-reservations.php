<?php
declare(strict_types=1);

require __DIR__ . '/support.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    method_not_allowed();
}

require_admin();

$range = normalize_report_range($_GET);

if (isset($range['errors'])) {
    send_json(422, [
        'message' => $range['errors'][0],
        'errors' => $range['errors'],
    ]);
}

$report = build_reservations_report($range['startDate'], $range['endDate']);
log_action('reservations_report_generated', 'report', null, [
    'startDate' => $range['startDate'],
    'endDate' => $range['endDate'],
    'total' => $report['total'],
]);

if (normalize_text($_GET['format'] ?? '') === 'csv') {
    send_csv(
        'reporte-reservas-' . $range['startDate'] . '-' . $range['endDate'] . '.csv',
        $report['reservations']
    );
}

send_json(200, $report);
