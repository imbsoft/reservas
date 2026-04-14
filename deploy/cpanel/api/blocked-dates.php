<?php
declare(strict_types=1);

require __DIR__ . '/support.php';

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    send_json(200, ['blockedDates' => list_blocked_dates()]);
}

require_admin();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    send_json(201, ['blockedDate' => block_date(read_request_json())]);
}

if ($_SERVER['REQUEST_METHOD'] === 'DELETE') {
    $id = (int) normalize_text($_GET['id'] ?? '');
    if ($id <= 0) {
        send_json(422, ['message' => 'Falta el identificador de la fecha bloqueada.']);
    }
    unblock_date($id);
    send_json(200, ['ok' => true]);
}

method_not_allowed();
