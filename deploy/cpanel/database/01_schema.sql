CREATE TABLE IF NOT EXISTS academic_calendar_settings (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  institution_name VARCHAR(180) NOT NULL DEFAULT 'Unidad Educativa Rosa de Jesus Cordero "Catalinas"',
  allow_weekends TINYINT(1) NOT NULL DEFAULT 1,
  max_range_days SMALLINT UNSIGNED NOT NULL DEFAULT 370,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO academic_calendar_settings (id, start_date, end_date, institution_name, allow_weekends, max_range_days)
VALUES (1, '2026-01-01', '2026-12-31', 'Unidad Educativa Rosa de Jesus Cordero "Catalinas"', 1, 370)
ON DUPLICATE KEY UPDATE
  start_date = VALUES(start_date),
  end_date = VALUES(end_date),
  institution_name = VALUES(institution_name),
  allow_weekends = VALUES(allow_weekends),
  max_range_days = VALUES(max_range_days);

CREATE TABLE IF NOT EXISTS reservations (
  id CHAR(32) NOT NULL PRIMARY KEY,
  reservation_date DATE NOT NULL,
  event_type ENUM(
    'clase-especial',
    'examen',
    'tutoria',
    'taller',
    'reunion',
    'ceremonia',
    'otro'
  ) NOT NULL,
  event_name VARCHAR(120) NOT NULL,
  space_name VARCHAR(120) NOT NULL DEFAULT 'Por definir',
  last_names VARCHAR(100) NOT NULL,
  first_names VARCHAR(100) NOT NULL,
  national_id VARCHAR(20) NOT NULL,
  email VARCHAR(160) NOT NULL,
  address VARCHAR(220) NOT NULL,
  phone VARCHAR(40) NOT NULL,
  notes VARCHAR(255) NOT NULL DEFAULT '',
  status ENUM('pendiente', 'confirmada', 'cancelada') NOT NULL DEFAULT 'pendiente',
  cancel_reason VARCHAR(255) NULL,
  canceled_at DATETIME NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NULL,
  active_reservation_date DATE GENERATED ALWAYS AS (
    CASE WHEN status IN ('pendiente', 'confirmada') THEN reservation_date ELSE NULL END
  ) STORED,
  UNIQUE KEY uniq_reservations_active_date (active_reservation_date),
  KEY idx_reservations_date (reservation_date),
  KEY idx_reservations_status (status),
  KEY idx_reservations_space_name (space_name),
  KEY idx_reservations_student (national_id),
  KEY idx_reservations_event_type (event_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS blocked_dates (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  blocked_date DATE NOT NULL,
  reason VARCHAR(180) NOT NULL,
  created_at DATETIME NOT NULL,
  UNIQUE KEY uniq_blocked_dates_date (blocked_date),
  KEY idx_blocked_dates_date (blocked_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(60) NOT NULL,
  entity_id VARCHAR(64) NULL,
  payload LONGTEXT NULL,
  ip_address VARCHAR(45) NULL,
  user_agent VARCHAR(255) NULL,
  created_at DATETIME NOT NULL,
  KEY idx_audit_logs_created_at (created_at),
  KEY idx_audit_logs_entity (entity_type, entity_id),
  KEY idx_audit_logs_action (action)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
