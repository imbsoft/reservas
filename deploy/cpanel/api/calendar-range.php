<?php
declare(strict_types=1);

require __DIR__ . '/support.php';

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    send_json(200, get_calendar_range());
}

if ($method === 'PUT') {
    require_admin();
    $payload = read_request_json();
    $range = normalize_calendar_range($payload);

    if (isset($range['errors'])) {
        send_json(422, [
            'message' => $range['errors'][0],
            'errors' => $range['errors'],
        ]);
    }

    save_calendar_range($range);
    log_action('calendar_range_updated', 'calendar_range', '1', $range);
    send_json(200, $range);
}

method_not_allowed();
