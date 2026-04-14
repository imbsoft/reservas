<?php
declare(strict_types=1);

require __DIR__ . '/support.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET' && $_SERVER['REQUEST_METHOD'] !== 'POST') {
    method_not_allowed();
}

require_admin();

$payload = $_SERVER['REQUEST_METHOD'] === 'POST' ? read_request_json() : $_GET;
$to = normalize_text($payload['to'] ?? app_config('APP_ADMIN_EMAIL', ''));

if (!filter_var($to, FILTER_VALIDATE_EMAIL)) {
    send_json(422, ['message' => 'Configura o envia un correo valido en el parametro to.']);
}

$reservation = [
    'id' => 'mail-test-' . bin2hex(random_bytes(4)),
    'reservationDate' => gmdate('Y-m-d'),
    'eventType' => 'otro',
    'eventName' => 'Prueba de correo',
    'spaceName' => 'cPanel',
    'lastNames' => 'Sistema',
    'firstNames' => 'Reservas',
    'email' => $to,
    'status' => 'pendiente',
];

send_reservation_email(
    $to,
    'Prueba de correo - Calendario Reservas',
    reservation_email_body($reservation, 'Este es un correo de prueba enviado desde el sistema de reservas.'),
    'mail_test',
    $reservation
);

send_json(200, [
    'ok' => true,
    'message' => 'Prueba de correo procesada. Revisa la bandeja y audit_logs para confirmar si fue enviada.',
    'mode' => app_config('APP_EMAIL_MODE', 'off'),
    'to' => $to,
]);
