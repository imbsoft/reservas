<?php
declare(strict_types=1);

const DB_HOST = 'localhost';
const DB_NAME = 'catalinasedu_reservas';
const DB_USER = 'catalinasedu_rsv';
const DB_PASSWORD = 'CAMBIA_ESTA_CLAVE';
const APP_ADMIN_KEY = 'CAMBIA_ESTA_CLAVE_ADMIN';

// Correo:
// - 'off': no envia correos.
// - 'native': usa mail() de PHP/cPanel. Requiere que el hosting permita envios.
// - 'smtp': usa SMTP autenticado. Para Outlook usa STARTTLS en puerto 587.
const APP_EMAIL_MODE = 'off';
const APP_MAIL_FROM = 'nombre@outlook.com';
const APP_MAIL_FROM_NAME = 'Calendario - Reservas';
const APP_ADMIN_EMAIL = 'nombre@outlook.com';
const APP_SMTP_HOST = 'smtp-mail.outlook.com';
const APP_SMTP_PORT = 587;
const APP_SMTP_SECURE = 'tls'; // STARTTLS
const APP_SMTP_USER = 'nombre@outlook.com';
const APP_SMTP_PASSWORD = 'CAMBIA_CONTRASENA_OUTLOOK_O_APP_PASSWORD';
