<?php
declare(strict_types=1);

require __DIR__ . '/support.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    method_not_allowed();
}

require_admin();

$payload = read_request_json();
$id = normalize_text($payload['id'] ?? '');

if ($id === '') {
    send_json(422, ['message' => 'Falta el identificador de la reserva.']);
}

send_json(200, ['reservation' => cancel_reservation($id, normalize_text($payload['reason'] ?? ''))]);
