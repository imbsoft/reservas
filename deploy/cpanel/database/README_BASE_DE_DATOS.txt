BASE DE DATOS MYSQL PARA CPANEL

Nombre recomendado de base de datos:
catalinasedu_reservas

Nombre recomendado de usuario:
catalinasedu_rsv

Pasos:
1. Entra a cPanel > MySQL Databases.
2. Crea la base de datos reservas. cPanel la dejara como catalinasedu_reservas.
3. Crea el usuario rsv. cPanel lo dejara como catalinasedu_rsv.
4. Genera una clave segura y guardala.
5. Agrega el usuario a la base de datos con ALL PRIVILEGES.
6. Entra a phpMyAdmin.
7. Selecciona la base catalinasedu_reservas.
8. Ve a Importar y sube database/01_schema.sql.
9. Si ya habias importado la version MySQL anterior, importa tambien database/02_upgrade_existing_mysql.sql una sola vez.
10. Edita api/db_config.php con:

const DB_HOST = 'localhost';
const DB_NAME = 'catalinasedu_reservas';
const DB_USER = 'catalinasedu_rsv';
const DB_PASSWORD = 'LA_CLAVE_QUE_CREASTE';
const APP_ADMIN_KEY = 'UNA_CLAVE_ADMINISTRATIVA_LARGA';

11. Abre https://reservas.catalinas.edu.ec/api/health.
Debe responder:
{"ok":true,"database":true}
