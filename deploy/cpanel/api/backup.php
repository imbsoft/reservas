<?php
declare(strict_types=1);

require __DIR__ . '/support.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    method_not_allowed();
}

require_admin();
log_action('backup_generated', 'backup', null, []);

$payload = json_encode(backup_payload(), JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

http_response_code(200);
header('Content-Type: application/json; charset=utf-8');
header('Content-Disposition: attachment; filename="respaldo-reservas-' . gmdate('Y-m-d') . '.json"');
echo $payload;
exit;
