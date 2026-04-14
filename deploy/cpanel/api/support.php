<?php
declare(strict_types=1);

require __DIR__ . '/db_config.php';

const EVENT_TYPES = [
    'clase-especial',
    'examen',
    'tutoria',
    'taller',
    'reunion',
    'ceremonia',
    'otro',
];

const EVENT_TYPE_LABELS = [
    'clase-especial' => 'Clase especial',
    'examen' => 'Examen',
    'tutoria' => 'Tutoria',
    'taller' => 'Taller',
    'reunion' => 'Reunion academica',
    'ceremonia' => 'Ceremonia',
    'otro' => 'Otro evento',
];

const RESERVATION_STATUS = [
    'pendiente',
    'confirmada',
    'cancelada',
];

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Content-Type, X-Admin-Key');
header('Access-Control-Allow-Methods: GET,POST,PUT,DELETE,OPTIONS');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

function send_json(int $statusCode, array $payload): void
{
    http_response_code($statusCode);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function send_csv(string $fileName, array $rows): void
{
    http_response_code(200);
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="' . $fileName . '"');

    $output = fopen('php://output', 'w');
    fwrite($output, "\xEF\xBB\xBF");
    fputcsv($output, [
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
        'Motivo de cancelacion',
        'Creado',
    ]);

    foreach ($rows as $row) {
        fputcsv($output, [
            $row['reservationDate'],
            event_type_label($row['eventType']),
            $row['eventName'],
            $row['spaceName'] ?? '',
            $row['lastNames'],
            $row['firstNames'],
            $row['nationalId'],
            $row['email'],
            $row['address'],
            $row['phone'],
            $row['notes'],
            $row['status'],
            $row['cancelReason'],
            $row['createdAt'],
        ]);
    }

    fclose($output);
    exit;
}

function method_not_allowed(): void
{
    send_json(405, ['message' => 'Metodo no permitido.']);
}

function require_admin(): void
{
    if (!defined('APP_ADMIN_KEY') || APP_ADMIN_KEY === '' || APP_ADMIN_KEY === 'CAMBIA_ESTA_CLAVE_ADMIN') {
        send_json(500, ['message' => 'Configura APP_ADMIN_KEY en api/db_config.php para usar el panel administrativo.']);
    }

    $provided = $_SERVER['HTTP_X_ADMIN_KEY'] ?? ($_GET['adminKey'] ?? '');
    if (!hash_equals(APP_ADMIN_KEY, (string) $provided)) {
        send_json(401, ['message' => 'Clave administrativa incorrecta.']);
    }
}

function db(): PDO
{
    static $connection = null;

    if ($connection instanceof PDO) {
        return $connection;
    }

    if (!extension_loaded('pdo_mysql')) {
        send_json(500, ['message' => 'El servidor no tiene habilitada la extension pdo_mysql de PHP.']);
    }

    if (DB_NAME === 'REEMPLAZA_NOMBRE_BASE_DE_DATOS' || DB_USER === 'REEMPLAZA_USUARIO_BASE_DE_DATOS') {
        send_json(500, ['message' => 'Configura api/db_config.php con las credenciales MySQL de cPanel.']);
    }

    try {
        $dsn = 'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4';
        $connection = new PDO($dsn, DB_USER, DB_PASSWORD, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
        $connection->exec("SET time_zone = '+00:00'");
    } catch (PDOException $error) {
        send_json(500, ['message' => 'No se pudo conectar con la base de datos MySQL. Revisa api/db_config.php.']);
    }

    return $connection;
}

function read_request_json(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }

    if (strlen($raw) > 64000) {
        send_json(413, ['message' => 'La solicitud es demasiado grande.']);
    }

    $data = json_decode($raw, true);
    if (!is_array($data)) {
        send_json(400, ['message' => 'El cuerpo de la solicitud no es JSON valido.']);
    }

    return $data;
}

function default_calendar_range(): array
{
    $year = date('Y');
    return [
        'startDate' => $year . '-01-01',
        'endDate' => $year . '-12-31',
    ];
}

function get_calendar_range(): array
{
    $statement = db()->query(
        'SELECT start_date, end_date, institution_name, allow_weekends, max_range_days
           FROM academic_calendar_settings
          WHERE id = 1
          LIMIT 1'
    );
    $row = $statement->fetch();

    if (!$row) {
        $range = default_calendar_range();
        save_calendar_range($range);
        return $range;
    }

    return [
        'startDate' => $row['start_date'],
        'endDate' => $row['end_date'],
        'institutionName' => $row['institution_name'] ?? 'Unidad Educativa Rosa de Jesus Cordero "Catalinas"',
        'allowWeekends' => (bool) ($row['allow_weekends'] ?? 1),
        'maxRangeDays' => (int) ($row['max_range_days'] ?? 370),
    ];
}

function save_calendar_range(array $range): array
{
    $statement = db()->prepare(
        'INSERT INTO academic_calendar_settings (id, start_date, end_date, institution_name, allow_weekends, max_range_days)
         VALUES (1, :start_date, :end_date, :institution_name, :allow_weekends, :max_range_days)
         ON DUPLICATE KEY UPDATE
            start_date = VALUES(start_date),
            end_date = VALUES(end_date),
            institution_name = VALUES(institution_name),
            allow_weekends = VALUES(allow_weekends),
            max_range_days = VALUES(max_range_days)'
    );
    $statement->execute([
        ':start_date' => $range['startDate'],
        ':end_date' => $range['endDate'],
        ':institution_name' => $range['institutionName'] ?? 'Unidad Educativa Rosa de Jesus Cordero "Catalinas"',
        ':allow_weekends' => isset($range['allowWeekends']) ? (int) (bool) $range['allowWeekends'] : 1,
        ':max_range_days' => (int) ($range['maxRangeDays'] ?? 370),
    ]);

    return $range;
}

function normalize_calendar_range(array $input): array
{
    $startDate = normalize_text($input['startDate'] ?? '');
    $endDate = normalize_text($input['endDate'] ?? '');
    $errors = [];

    if ($startDate === '' || !is_iso_date($startDate)) {
        $errors[] = 'La fecha de inicio del calendario no es valida.';
    }

    if ($endDate === '' || !is_iso_date($endDate)) {
        $errors[] = 'La fecha de fin del calendario no es valida.';
    }

    if ($startDate !== '' && $endDate !== '' && $startDate > $endDate) {
        $errors[] = 'La fecha de inicio debe ser anterior o igual a la fecha de fin.';
    }

    if ($startDate !== '' && $endDate !== '' && is_iso_date($startDate) && is_iso_date($endDate)) {
        $days = days_between($startDate, $endDate);
        if ($days > 370) {
            $errors[] = 'El rango del calendario no debe superar un ano academico.';
        }
    }

    if (count($errors) > 0) {
        return ['errors' => $errors];
    }

    return ['startDate' => $startDate, 'endDate' => $endDate];
}

function normalize_report_range(array $query): array
{
    $default = get_calendar_range();
    $startDate = normalize_text($query['startDate'] ?? $query['from'] ?? $default['startDate']);
    $endDate = normalize_text($query['endDate'] ?? $query['to'] ?? $default['endDate']);
    return normalize_calendar_range(['startDate' => $startDate, 'endDate' => $endDate]);
}

function normalize_reservation_input(array $input): array
{
    return [
        'reservationDate' => normalize_text($input['reservationDate'] ?? ''),
        'eventType' => normalize_text($input['eventType'] ?? ''),
        'eventName' => normalize_text($input['eventName'] ?? ''),
        'spaceName' => normalize_text($input['spaceName'] ?? ''),
        'lastNames' => normalize_text($input['lastNames'] ?? ''),
        'firstNames' => normalize_text($input['firstNames'] ?? ''),
        'nationalId' => normalize_national_id($input['nationalId'] ?? ''),
        'email' => strtolower(normalize_text($input['email'] ?? '')),
        'address' => normalize_text($input['address'] ?? ''),
        'phone' => normalize_text($input['phone'] ?? ''),
        'notes' => normalize_text($input['notes'] ?? ''),
    ];
}

function validate_reservation(array $input, array $range): array
{
    $errors = [];

    if ($input['reservationDate'] === '' || !is_iso_date($input['reservationDate'])) {
        $errors[] = 'Selecciona una fecha valida para la reserva.';
    } elseif (!is_date_within_range($input['reservationDate'], $range)) {
        $errors[] = 'La fecha seleccionada esta fuera del periodo habilitado.';
    }

    if (!in_array($input['eventType'], EVENT_TYPES, true)) {
        $errors[] = 'Selecciona un tipo de evento valido.';
    }

    if (text_length($input['eventName']) < 3) {
        $errors[] = 'El nombre del evento debe tener al menos 3 caracteres.';
    }

    if (text_length($input['spaceName']) < 3) {
        $errors[] = 'Selecciona o escribe el espacio solicitado.';
    }

    if (text_length($input['lastNames']) < 2) {
        $errors[] = 'Ingresa los apellidos de la estudiante.';
    }

    if (text_length($input['firstNames']) < 2) {
        $errors[] = 'Ingresa los nombres de la estudiante.';
    }

    if (!is_valid_ecuadorian_cedula($input['nationalId'])) {
        $errors[] = 'Ingresa un numero de cedula ecuatoriana valido.';
    }

    if (!filter_var($input['email'], FILTER_VALIDATE_EMAIL)) {
        $errors[] = 'Ingresa un correo electronico valido.';
    }

    if (text_length($input['address']) < 5) {
        $errors[] = 'Ingresa una direccion completa.';
    }

    if (!preg_match('/^\+?[0-9][0-9\s().-]{5,22}[0-9]$/', $input['phone']) || count_digits($input['phone']) < 7) {
        $errors[] = 'Ingresa un telefono valido.';
    }

    return $errors;
}

function list_reservations(?string $startDate = null, ?string $endDate = null, string $status = 'activas'): array
{
    $sql =
        'SELECT id, reservation_date, event_type, event_name, space_name, last_names, first_names,
                national_id, email, address, phone, notes, status, cancel_reason, canceled_at, created_at
           FROM reservations';
    $params = [];
    $conditions = [];

    if ($status === 'activas') {
        $conditions[] = 'status IN ("pendiente", "confirmada")';
    } elseif ($status !== 'todas') {
        $conditions[] = 'status = :status';
        $params[':status'] = $status;
    }

    if ($startDate !== null && $endDate !== null) {
        $conditions[] = 'reservation_date BETWEEN :start_date AND :end_date';
        $params[':start_date'] = $startDate;
        $params[':end_date'] = $endDate;
    }

    if (count($conditions) > 0) {
        $sql .= ' WHERE ' . implode(' AND ', $conditions);
    }

    $sql .= ' ORDER BY reservation_date ASC, created_at ASC';
    $statement = db()->prepare($sql);
    $statement->execute($params);

    return array_map('map_reservation_row', $statement->fetchAll());
}

function create_reservation(array $payload): array
{
    $range = get_calendar_range();
    $errors = validate_reservation($payload, $range);

    if (count($errors) > 0) {
        log_action('reservation_validation_failed', 'reservation', null, ['errors' => $errors, 'payload' => $payload]);
        send_json(422, [
            'message' => $errors[0],
            'errors' => $errors,
        ]);
    }

    $blocked = db()->prepare('SELECT reason FROM blocked_dates WHERE blocked_date = :blocked_date LIMIT 1');
    $blocked->execute([':blocked_date' => $payload['reservationDate']]);
    $blockedRow = $blocked->fetch();
    if ($blockedRow) {
        send_json(409, [
            'message' => 'Fecha bloqueada: ' . $blockedRow['reason'],
            'date' => $payload['reservationDate'],
        ]);
    }

    $reservation = array_merge(['id' => bin2hex(random_bytes(16))], $payload);
    $createdAt = gmdate('Y-m-d H:i:s');

    try {
        db()->beginTransaction();

        $statement = db()->prepare(
            'INSERT INTO reservations
                (id, reservation_date, event_type, event_name, space_name, last_names, first_names,
                 national_id, email, address, phone, notes, status, created_at)
             VALUES
                (:id, :reservation_date, :event_type, :event_name, :space_name, :last_names, :first_names,
                 :national_id, :email, :address, :phone, :notes, "pendiente", :created_at)'
        );
        $statement->execute([
            ':id' => $reservation['id'],
            ':reservation_date' => $reservation['reservationDate'],
            ':event_type' => $reservation['eventType'],
            ':event_name' => $reservation['eventName'],
            ':space_name' => $reservation['spaceName'],
            ':last_names' => $reservation['lastNames'],
            ':first_names' => $reservation['firstNames'],
            ':national_id' => $reservation['nationalId'],
            ':email' => $reservation['email'],
            ':address' => $reservation['address'],
            ':phone' => $reservation['phone'],
            ':notes' => $reservation['notes'],
            ':created_at' => $createdAt,
        ]);

        log_action('reservation_created', 'reservation', $reservation['id'], $reservation);
        db()->commit();
    } catch (PDOException $error) {
        if (db()->inTransaction()) {
            db()->rollBack();
        }

        if ($error->getCode() === '23000') {
            log_action('reservation_conflict', 'reservation', null, ['date' => $reservation['reservationDate']]);
            send_json(409, [
                'message' => 'Reserva ocupada. Elige otro dia disponible.',
                'date' => $reservation['reservationDate'],
            ]);
        }

        send_json(500, ['message' => 'No se pudo guardar la reserva en MySQL.']);
    }

    $reservation['createdAt'] = iso_datetime($createdAt);
    $reservation['status'] = 'pendiente';
    notify_reservation_created($reservation);
    return $reservation;
}

function build_reservations_report(string $startDate, string $endDate): array
{
    $reservations = list_reservations($startDate, $endDate, 'todas');
    $byEventType = [];

    foreach ($reservations as $reservation) {
        $eventType = $reservation['eventType'];
        if (!isset($byEventType[$eventType])) {
            $byEventType[$eventType] = [
                'eventType' => $eventType,
                'label' => event_type_label($eventType),
                'total' => 0,
            ];
        }
        $byEventType[$eventType]['total'] += 1;
    }

    return [
        'startDate' => $startDate,
        'endDate' => $endDate,
        'total' => count($reservations),
        'pending' => count(array_filter($reservations, fn ($reservation) => $reservation['status'] === 'pendiente')),
        'confirmed' => count(array_filter($reservations, fn ($reservation) => $reservation['status'] === 'confirmada')),
        'cancelled' => count(array_filter($reservations, fn ($reservation) => $reservation['status'] === 'cancelada')),
        'byEventType' => array_values($byEventType),
        'reservations' => $reservations,
    ];
}

function cancel_reservation(string $id, string $reason): array
{
    $reason = normalize_text($reason);
    if ($reason === '') {
        $reason = 'Cancelada desde el panel administrativo.';
    }

    $statement = db()->prepare(
        'UPDATE reservations
            SET status = "cancelada",
                cancel_reason = :cancel_reason,
                canceled_at = :canceled_at,
                updated_at = :updated_at
          WHERE id = :id AND status IN ("pendiente", "confirmada")'
    );
    $now = gmdate('Y-m-d H:i:s');
    $statement->execute([
        ':id' => $id,
        ':cancel_reason' => $reason,
        ':canceled_at' => $now,
        ':updated_at' => $now,
    ]);

    if ($statement->rowCount() === 0) {
        send_json(404, ['message' => 'No se encontro una reserva activa para cancelar.']);
    }

    log_action('reservation_cancelled', 'reservation', $id, ['reason' => $reason]);

    $select = db()->prepare(
        'SELECT id, reservation_date, event_type, event_name, space_name, last_names, first_names,
                national_id, email, address, phone, notes, status, cancel_reason, canceled_at, created_at
           FROM reservations
          WHERE id = :id
          LIMIT 1'
    );
    $select->execute([':id' => $id]);
    $reservation = map_reservation_row($select->fetch());
    notify_reservation_cancelled($reservation, $reason);

    return $reservation;
}

function approve_reservation(string $id): array
{
    $now = gmdate('Y-m-d H:i:s');
    $statement = db()->prepare(
        'UPDATE reservations
            SET status = "confirmada",
                updated_at = :updated_at
          WHERE id = :id AND status = "pendiente"'
    );
    $statement->execute([
        ':id' => $id,
        ':updated_at' => $now,
    ]);

    if ($statement->rowCount() === 0) {
        send_json(404, ['message' => 'No se encontro una reserva pendiente para aprobar.']);
    }

    log_action('reservation_approved', 'reservation', $id, []);

    $select = db()->prepare(
        'SELECT id, reservation_date, event_type, event_name, space_name, last_names, first_names,
                national_id, email, address, phone, notes, status, cancel_reason, canceled_at, created_at
           FROM reservations
          WHERE id = :id
          LIMIT 1'
    );
    $select->execute([':id' => $id]);
    $reservation = map_reservation_row($select->fetch());
    notify_reservation_approved($reservation);

    return $reservation;
}

function list_blocked_dates(): array
{
    $statement = db()->query(
        'SELECT id, blocked_date, reason, created_at
           FROM blocked_dates
          ORDER BY blocked_date ASC'
    );

    return array_map(fn ($row) => [
        'id' => (int) $row['id'],
        'blockedDate' => $row['blocked_date'],
        'reason' => $row['reason'],
        'createdAt' => iso_datetime($row['created_at']),
    ], $statement->fetchAll());
}

function block_date(array $payload): array
{
    $date = normalize_text($payload['blockedDate'] ?? $payload['date'] ?? '');
    $reason = normalize_text($payload['reason'] ?? '');

    if (!is_iso_date($date)) {
        send_json(422, ['message' => 'Selecciona una fecha valida para bloquear.']);
    }

    if (text_length($reason) < 3) {
        send_json(422, ['message' => 'Ingresa un motivo para bloquear la fecha.']);
    }

    try {
        $statement = db()->prepare(
            'INSERT INTO blocked_dates (blocked_date, reason, created_at)
             VALUES (:blocked_date, :reason, :created_at)'
        );
        $statement->execute([
            ':blocked_date' => $date,
            ':reason' => $reason,
            ':created_at' => gmdate('Y-m-d H:i:s'),
        ]);
    } catch (PDOException $error) {
        if ($error->getCode() === '23000') {
            send_json(409, ['message' => 'La fecha ya esta bloqueada.']);
        }
        send_json(500, ['message' => 'No se pudo bloquear la fecha.']);
    }

    $id = (int) db()->lastInsertId();
    log_action('date_blocked', 'blocked_date', (string) $id, ['date' => $date, 'reason' => $reason]);

    return [
        'id' => $id,
        'blockedDate' => $date,
        'reason' => $reason,
        'createdAt' => gmdate('c'),
    ];
}

function unblock_date(int $id): void
{
    $statement = db()->prepare('DELETE FROM blocked_dates WHERE id = :id');
    $statement->execute([':id' => $id]);

    if ($statement->rowCount() === 0) {
        send_json(404, ['message' => 'No se encontro la fecha bloqueada.']);
    }

    log_action('date_unblocked', 'blocked_date', (string) $id, []);
}

function backup_payload(): array
{
    return [
        'generatedAt' => gmdate('c'),
        'settings' => get_calendar_range(),
        'reservations' => list_reservations(null, null, 'todas'),
        'blockedDates' => list_blocked_dates(),
    ];
}

function log_action(string $action, string $entityType, ?string $entityId, array $payload): void
{
    try {
        $statement = db()->prepare(
            'INSERT INTO audit_logs (action, entity_type, entity_id, payload, ip_address, user_agent, created_at)
             VALUES (:action, :entity_type, :entity_id, :payload, :ip_address, :user_agent, :created_at)'
        );
        $statement->execute([
            ':action' => $action,
            ':entity_type' => $entityType,
            ':entity_id' => $entityId,
            ':payload' => json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            ':ip_address' => $_SERVER['REMOTE_ADDR'] ?? null,
            ':user_agent' => substr($_SERVER['HTTP_USER_AGENT'] ?? '', 0, 255),
            ':created_at' => gmdate('Y-m-d H:i:s'),
        ]);
    } catch (Throwable $error) {
    }
}

function map_reservation_row(array $row): array
{
    return [
        'id' => $row['id'],
        'reservationDate' => $row['reservation_date'],
        'eventType' => $row['event_type'],
        'eventName' => $row['event_name'],
        'spaceName' => $row['space_name'] ?? 'Por definir',
        'lastNames' => $row['last_names'],
        'firstNames' => $row['first_names'],
        'nationalId' => $row['national_id'],
        'email' => $row['email'],
        'address' => $row['address'],
        'phone' => $row['phone'],
        'notes' => $row['notes'] ?? '',
        'status' => $row['status'] ?? 'confirmada',
        'cancelReason' => $row['cancel_reason'] ?? '',
        'canceledAt' => iso_datetime($row['canceled_at'] ?? null),
        'createdAt' => iso_datetime($row['created_at']),
    ];
}

function notify_reservation_created(array $reservation): void
{
    $subject = 'Solicitud de reserva recibida';
    $body = reservation_email_body($reservation, 'Tu solicitud de reserva fue recibida y queda pendiente de revision administrativa.');
    send_reservation_email($reservation['email'] ?? '', $subject, $body, 'user_created', $reservation);

    $adminEmail = app_config('APP_ADMIN_EMAIL', '');
    if (filter_var($adminEmail, FILTER_VALIDATE_EMAIL)) {
        send_reservation_email($adminEmail, 'Nueva reserva pendiente', reservation_email_body($reservation, 'Hay una nueva reserva pendiente de aprobacion.'), 'admin_created', $reservation);
    }
}

function notify_reservation_approved(array $reservation): void
{
    send_reservation_email(
        $reservation['email'] ?? '',
        'Reserva aprobada',
        reservation_email_body($reservation, 'Tu reserva fue aprobada.'),
        'user_approved',
        $reservation
    );
}

function notify_reservation_cancelled(array $reservation, string $reason): void
{
    send_reservation_email(
        $reservation['email'] ?? '',
        'Reserva cancelada',
        reservation_email_body($reservation, 'Tu reserva fue cancelada. Motivo: ' . $reason),
        'user_cancelled',
        $reservation
    );
}

function reservation_email_body(array $reservation, string $intro): string
{
    return implode("\n", [
        $intro,
        '',
        'Fecha: ' . format_email_date($reservation['reservationDate'] ?? ''),
        'Espacio: ' . ($reservation['spaceName'] ?? 'Por definir'),
        'Evento: ' . ($reservation['eventName'] ?? ''),
        'Tipo: ' . event_type_label($reservation['eventType'] ?? ''),
        'Responsable: ' . trim(($reservation['lastNames'] ?? '') . ' ' . ($reservation['firstNames'] ?? '')),
        'Estado: ' . status_label($reservation['status'] ?? 'pendiente'),
        '',
        'Calendario - Reservas',
    ]);
}

function send_reservation_email(string $to, string $subject, string $body, string $event, array $reservation): array
{
    $mode = strtolower((string) app_config('APP_EMAIL_MODE', 'off'));
    $result = [
        'sent' => false,
        'event' => $event,
        'mode' => $mode,
        'to' => $to,
        'message' => '',
    ];
    
    if ($mode === 'off') {
        log_action('email_skipped', 'reservation', $reservation['id'] ?? null, ['event' => $event, 'mode' => $mode, 'to' => $to]);
        $result['message'] = 'El envio de correos esta desactivado en APP_EMAIL_MODE.';
        return $result;
    }
    
    if (!filter_var($to, FILTER_VALIDATE_EMAIL)) {
        log_action('email_skipped', 'reservation', $reservation['id'] ?? null, ['event' => $event, 'mode' => $mode, 'to' => $to]);
        $result['message'] = 'El destinatario no es un correo valido.';
        return $result;
    }

    $from = app_config('APP_MAIL_FROM', 'no-reply@localhost');
    $fromName = app_config('APP_MAIL_FROM_NAME', 'Calendario - Reservas');

    $sent = false;
    $errorMessage = '';

    try {
        if ($mode === 'smtp') {
            $sent = send_smtp_email($to, $subject, $body, $from, $fromName);
        } elseif ($mode === 'native') {
            $sent = send_native_email($to, $subject, $body, $from, $fromName);
        } else {
            log_action('email_skipped', 'reservation', $reservation['id'] ?? null, ['event' => $event, 'mode' => $mode, 'to' => $to]);
            $result['message'] = 'Modo de correo no soportado: ' . $mode;
            return $result;
        }
    } catch (Throwable $error) {
        $sent = false;
        $errorMessage = $error->getMessage();
        log_action('email_error', 'reservation', $reservation['id'] ?? null, [
            'event' => $event,
            'to' => $to,
            'mode' => $mode,
            'message' => $errorMessage,
        ]);
    }

    log_action($sent ? 'email_sent' : 'email_failed', 'reservation', $reservation['id'] ?? null, [
        'event' => $event,
        'to' => $to,
        'mode' => $mode,
    ]);

    $result['sent'] = $sent;
    $result['message'] = $sent
        ? 'Correo enviado y aceptado por el servidor SMTP.'
        : ($errorMessage ?: 'El servidor no confirmo el envio. Revisa la configuracion SMTP.');

    return $result;
}

function send_native_email(string $to, string $subject, string $body, string $from, string $fromName): bool
{
    if (!function_exists('mail') || !filter_var($from, FILTER_VALIDATE_EMAIL)) {
        return false;
    }

    $headers = build_email_headers($from, $fromName);
    $encodedSubject = encode_mail_subject($subject);
    $parameters = '-f' . $from;

    return @mail($to, $encodedSubject, $body, implode("\r\n", $headers), $parameters);
}

function send_smtp_email(string $to, string $subject, string $body, string $from, string $fromName): bool
{
    $host = (string) app_config('APP_SMTP_HOST', '');
    $port = (int) app_config('APP_SMTP_PORT', 587);
    $secure = strtolower((string) app_config('APP_SMTP_SECURE', 'tls'));
    $username = (string) app_config('APP_SMTP_USER', '');
    $password = (string) app_config('APP_SMTP_PASSWORD', '');

    if ($host === '') {
        throw new RuntimeException('APP_SMTP_HOST no esta configurado.', 1);
    }

    if ($username === '') {
        throw new RuntimeException('APP_SMTP_USER no esta configurado.', 2);
    }

    if ($password === '' || $password === 'CAMBIA_CONTRASENA_OUTLOOK_O_APP_PASSWORD') {
        throw new RuntimeException('APP_SMTP_PASSWORD no esta configurado.', 3);
    }

    if (!filter_var($from, FILTER_VALIDATE_EMAIL)) {
        throw new RuntimeException('APP_MAIL_FROM no es un correo valido.', 4);
    }

    $context = stream_context_create([
        'ssl' => [
            'verify_peer' => false,
            'verify_peer_name' => false,
            'allow_self_signed' => true,
            'SNI_enabled' => true,
            'crypto_method' => STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT | STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT,
        ],
        'tcp' => [
            'no_delay' => true,
        ],
    ]);

    $timeout = 30;
    $errno = 0;
    $errstr = '';

    $address = 'tcp://' . $host . ':' . $port;

    $socket = @stream_socket_client(
        $address,
        $errno,
        $errstr,
        $timeout,
        STREAM_CLIENT_CONNECT,
        $context
    );

    if (!$socket) {
        throw new RuntimeException('No se pudo conectar al servidor SMTP. Codigo: ' . $errno . ', Error: ' . ($errstr ?: 'Conexion rechazada'), 10);
    }

    stream_set_timeout($socket, $timeout);
    stream_set_blocking($socket, true);

    $errorType = 'connection';

    try {
        $response = smtp_read_raw($socket);
        if (substr($response, 0, 3) !== '220') {
            throw new RuntimeException('El servidor SMTP no respondio con 220. Respuesta: ' . substr($response, 0, 100), 11);
        }

        $localName = smtp_local_name();
        smtp_send_raw($socket, 'EHLO ' . $localName);
        $response = smtp_read_raw($socket);
        if (substr($response, 0, 3) !== '250') {
            throw new RuntimeException('EHLO rechazado. Respuesta: ' . substr($response, 0, 100), 12);
        }

        $errorType = 'tls';

        if ($secure === 'tls' || $secure === 'starttls') {
            smtp_send_raw($socket, 'STARTTLS');
            $response = smtp_read_raw($socket);
            if (substr($response, 0, 3) !== '220') {
                throw new RuntimeException('STARTTLS rechazado. Respuesta: ' . substr($response, 0, 100), 13);
            }

            $cryptoMethod = STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT;
            if (defined('STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT')) {
                $cryptoMethod |= STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT;
            }

            if (!stream_socket_enable_crypto($socket, true, $cryptoMethod)) {
                throw new RuntimeException('No se pudo activar TLS para SMTP. Verifica certificados o configura SSLOPTIONS.', 20);
            }

            smtp_send_raw($socket, 'EHLO ' . $localName);
            $response = smtp_read_raw($socket);
            if (substr($response, 0, 3) !== '250') {
                throw new RuntimeException('EHLO despues de TLS rechazado.', 14);
            }
        }

        $errorType = 'authentication';

        smtp_send_raw($socket, 'AUTH LOGIN');
        $response = smtp_read_raw($socket);
        if (substr($response, 0, 3) !== '334') {
            throw new RuntimeException('AUTH LOGIN no aceptado. Respuesta: ' . substr($response, 0, 150), 15);
        }

        smtp_send_raw($socket, base64_encode($username));
        $response = smtp_read_raw($socket);
        if (substr($response, 0, 3) !== '334') {
            $responseLower = strtolower($response);
            if (strpos($responseLower, 'authentication failed') !== false || strpos($responseLower, 'incorrect') !== false) {
                throw new RuntimeException('Autenticacion fallida: usuario o contrasena incorrectos. Verifica APP_SMTP_USER y APP_SMTP_PASSWORD. Respuesta: ' . substr($response, 0, 200), 17);
            }
            throw new RuntimeException('Usuario no aceptado. Verifica APP_SMTP_USER. Respuesta: ' . substr($response, 0, 150), 16);
        }

        smtp_send_raw($socket, base64_encode($password));
        $response = smtp_read_raw($socket);
        if (substr($response, 0, 3) !== '235') {
            $responseLower = strtolower($response);
            if (strpos($responseLower, 'authentication failed') !== false || strpos($responseLower, 'incorrect') !== false || strpos($responseLower, '535') !== false) {
                throw new RuntimeException('Autenticacion fallida: contrasena incorrecta. Verifica APP_SMTP_PASSWORD. Si usas MFA, genera una App Password en tu cuenta de Microsoft. Respuesta: ' . substr($response, 0, 200), 17);
            }
            throw new RuntimeException('Autenticacion fallida. Verifica credenciales. Respuesta: ' . substr($response, 0, 200), 17);
        }

        $errorType = 'sending';

        smtp_send_raw($socket, 'MAIL FROM:<' . $from . '>');
        $response = smtp_read_raw($socket);
        if (substr($response, 0, 3) !== '250') {
            throw new RuntimeException('MAIL FROM rechazado. Respuesta: ' . substr($response, 0, 100), 18);
        }

        smtp_send_raw($socket, 'RCPT TO:<' . $to . '>');
        $response = smtp_read_raw($socket);
        if (!in_array(substr($response, 0, 3), ['250', '251'], true)) {
            throw new RuntimeException('RCPT TO rechazado. Destinatario: ' . $to . '. Respuesta: ' . substr($response, 0, 100), 19);
        }

        smtp_send_raw($socket, 'DATA');
        $response = smtp_read_raw($socket);
        if (substr($response, 0, 3) !== '354') {
            throw new RuntimeException('DATA rechazado. Respuesta: ' . substr($response, 0, 100), 20);
        }

        $message = build_smtp_message($to, $subject, $body, $from, $fromName);
        fwrite($socket, smtp_dot_escape($message) . "\r\n.\r\n");

        $response = smtp_read_raw($socket);
        if (substr($response, 0, 3) !== '250') {
            throw new RuntimeException('Envio rechazado. Respuesta: ' . substr($response, 0, 150), 21);
        }

        smtp_send_raw($socket, 'QUIT');
        $response = smtp_read_raw($socket);

        return true;

    } catch (RuntimeException $e) {
        $code = $e->getCode();
        $errorMessages = [
            10 => 'connection',
            11 => 'connection',
            12 => 'connection',
            13 => 'tls',
            14 => 'tls',
            15 => 'authentication',
            16 => 'authentication',
            17 => 'authentication',
            18 => 'sending',
            19 => 'sending',
            20 => 'sending',
            21 => 'sending',
        ];
        $detectedType = $errorMessages[$code] ?? $errorType;
        throw new RuntimeException(
            'SMTP [' . $detectedType . '] (' . $code . '): ' . $e->getMessage(),
            $code
        );
    } finally {
        if (is_resource($socket)) {
            fclose($socket);
        }
    }
}

function smtp_send_raw($socket, string $command): void
{
    fwrite($socket, $command . "\r\n");
}

function smtp_read_raw($socket): string
{
    $response = '';
    $deadline = time() + 25;
    
    stream_set_timeout($socket, 25);
    
    while (!feof($socket)) {
        if (time() > $deadline) {
            throw new RuntimeException('Tiempo de espera agotado leyendo respuesta SMTP.');
        }
        
        $line = fgets($socket, 515);
        if ($line === false) {
            break;
        }
        $response .= $line;
        
        if (preg_match('/^\d{3}\s/', $line)) {
            break;
        }
    }
    
    if ($response === '') {
        throw new RuntimeException('No se recibio respuesta del servidor SMTP.');
    }
    
    return $response;
}

function build_email_headers(string $from, string $fromName): array
{
    return [
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'From: ' . mail_header_value($fromName) . ' <' . $from . '>',
        'Reply-To: ' . $from,
        'X-Mailer: PHP/' . phpversion(),
    ];
}

function build_smtp_message(string $to, string $subject, string $body, string $from, string $fromName): string
{
    $headers = array_merge([
        'To: <' . $to . '>',
        'Subject: ' . encode_mail_subject($subject),
        'Date: ' . date('r'),
    ], build_email_headers($from, $fromName));

    return implode("\r\n", $headers) . "\r\n\r\n" . normalize_mail_body($body);
}

function smtp_command($socket, string $command, array $expectedCodes): string
{
    fwrite($socket, $command . "\r\n");
    return smtp_expect($socket, $expectedCodes);
}

function smtp_expect($socket, array $expectedCodes): string
{
    $response = '';

    while (($line = fgets($socket, 515)) !== false) {
        $response .= $line;
        if (preg_match('/^\d{3}\s/', $line)) {
            break;
        }
    }

    $code = (int) substr($response, 0, 3);
    if (!in_array($code, $expectedCodes, true)) {
        throw new RuntimeException('Respuesta SMTP inesperada: ' . trim($response));
    }

    return $response;
}

function smtp_dot_escape(string $message): string
{
    $message = preg_replace('/^\./m', '..', normalize_mail_body($message));
    return str_replace("\n", "\r\n", $message);
}

function smtp_local_name(): string
{
    $host = $_SERVER['HTTP_HOST'] ?? 'localhost';
    return preg_replace('/[^A-Za-z0-9.-]/', '', $host) ?: 'localhost';
}

function encode_mail_subject(string $subject): string
{
    return '=?UTF-8?B?' . base64_encode($subject) . '?=';
}

function normalize_mail_body(string $body): string
{
    return str_replace(["\r\n", "\r"], "\n", $body);
}

function app_config(string $name, $default)
{
    return defined($name) ? constant($name) : $default;
}

function mail_header_value(string $value): string
{
    return trim(str_replace(["\r", "\n"], '', $value));
}

function status_label(string $status): string
{
    return [
        'pendiente' => 'Pendiente',
        'confirmada' => 'Confirmada',
        'cancelada' => 'Cancelada',
    ][$status] ?? 'Pendiente';
}

function format_email_date(string $date): string
{
    return $date !== '' ? $date : 'Por definir';
}

function event_type_label(string $value): string
{
    return EVENT_TYPE_LABELS[$value] ?? 'Evento';
}

function is_date_within_range(string $date, array $range): bool
{
    return is_iso_date($date) && $date >= $range['startDate'] && $date <= $range['endDate'];
}

function is_iso_date(string $value): bool
{
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $value)) {
        return false;
    }

    $parts = explode('-', $value);
    return checkdate((int) $parts[1], (int) $parts[2], (int) $parts[0]);
}

function is_valid_ecuadorian_cedula(string $value): bool
{
    $digits = normalize_national_id($value);
    if (!preg_match('/^\d{10}$/', $digits)) {
        return false;
    }

    $province = (int) substr($digits, 0, 2);
    $thirdDigit = (int) $digits[2];

    if (($province < 1 || $province > 24) && $province !== 30) {
        return false;
    }

    if ($thirdDigit >= 6) {
        return false;
    }

    $sum = 0;
    for ($index = 0; $index < 9; $index += 1) {
        $digit = (int) $digits[$index];
        if ($index % 2 === 0) {
            $digit *= 2;
            if ($digit > 9) {
                $digit -= 9;
            }
        }
        $sum += $digit;
    }

    $expected = (10 - ($sum % 10)) % 10;
    return $expected === (int) $digits[9];
}

function normalize_text($value): string
{
    return trim((string) preg_replace('/\s+/', ' ', (string) ($value ?? '')));
}

function normalize_national_id($value): string
{
    return preg_replace('/\D+/', '', (string) ($value ?? ''));
}

function count_digits(string $value): int
{
    return strlen(preg_replace('/\D+/', '', $value));
}

function text_length(string $value): int
{
    if (function_exists('mb_strlen')) {
        return mb_strlen($value);
    }

    return strlen($value);
}

function days_between(string $startDate, string $endDate): int
{
    $start = new DateTimeImmutable($startDate . ' 00:00:00', new DateTimeZone('UTC'));
    $end = new DateTimeImmutable($endDate . ' 00:00:00', new DateTimeZone('UTC'));
    return (int) $start->diff($end)->format('%a');
}

function iso_datetime(?string $value): string
{
    if ($value === null || trim($value) === '') {
        return '';
    }

    return str_replace(' ', 'T', $value) . 'Z';
}
