<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

$host = 'smtp.office365.com';
$port = 587;
$timeout = 10;

$result = [
    'test' => 'smtp_connection',
    'host' => $host,
    'port' => $port,
    'success' => false,
    'error' => '',
    'errno' => 0,
    'debug' => '',
];

$errno = 0;
$errstr = '';

$socket = @fsockopen($host, $port, $errno, $errstr, $timeout);

if (!$socket) {
    $result['success'] = false;
    $result['error'] = $errstr ?: 'Connection failed';
    $result['errno'] = $errno;
    
    if ($errno === 0) {
        $result['debug'] = 'Puerto bloqueado o firewall impide la conexion. El hosting probablemente bloquea conexiones salientes al puerto 587.';
    } elseif ($errno === 111) {
        $result['debug'] = 'Conexion rechazada - el servidor existe pero no acepta conexiones en este puerto.';
    } elseif ($errno === 110) {
        $result['debug'] = 'Tiempo de espera agotado - la red del servidor no puede alcanzar el destino.';
    } else {
        $result['debug'] = 'Error de red codigo: ' . $errno;
    }
} else {
    $result['success'] = true;
    $result['debug'] = 'Conexion exitosa al puerto 587. El hosting NO bloquea este puerto.';
    
    $line = fgets($socket, 515);
    $result['smtp_banner'] = $line ?: '(sin respuesta)';
    
    fwrite($socket, "QUIT\r\n");
    fgets($socket, 515);
    fclose($socket);
}

echo json_encode($result, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);