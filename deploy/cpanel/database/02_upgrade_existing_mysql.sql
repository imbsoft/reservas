ALTER TABLE academic_calendar_settings
  ADD COLUMN institution_name VARCHAR(180) NOT NULL DEFAULT 'Unidad Educativa Rosa de Jesus Cordero "Catalinas"',
  ADD COLUMN allow_weekends TINYINT(1) NOT NULL DEFAULT 1,
  ADD COLUMN max_range_days SMALLINT UNSIGNED NOT NULL DEFAULT 370;

ALTER TABLE reservations
  DROP INDEX uniq_reservations_date,
  ADD COLUMN status ENUM('confirmada', 'cancelada') NOT NULL DEFAULT 'confirmada',
  ADD COLUMN cancel_reason VARCHAR(255) NULL,
  ADD COLUMN canceled_at DATETIME NULL,
  ADD COLUMN active_reservation_date DATE GENERATED ALWAYS AS (
    CASE WHEN status = 'confirmada' THEN reservation_date ELSE NULL END
  ) STORED,
  ADD UNIQUE KEY uniq_reservations_active_date (active_reservation_date),
  ADD KEY idx_reservations_status (status);

CREATE TABLE IF NOT EXISTS blocked_dates (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  blocked_date DATE NOT NULL,
  reason VARCHAR(180) NOT NULL,
  created_at DATETIME NOT NULL,
  UNIQUE KEY uniq_blocked_dates_date (blocked_date),
  KEY idx_blocked_dates_date (blocked_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
