<?php
declare(strict_types=1);

error_reporting(E_ALL);
ini_set('display_errors', 1);

require __DIR__ . '/support.php';

db()->query('SELECT 1');

send_json(200, [
    'ok' => true,
    'database' => true,
]);
