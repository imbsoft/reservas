ALTER TABLE reservations
  ADD COLUMN space_name VARCHAR(120) NOT NULL DEFAULT 'Por definir' AFTER event_name;

ALTER TABLE reservations
  MODIFY COLUMN status ENUM('pendiente', 'confirmada', 'cancelada') NOT NULL DEFAULT 'pendiente';

ALTER TABLE reservations
  DROP INDEX uniq_reservations_active_date,
  DROP COLUMN active_reservation_date;

ALTER TABLE reservations
  ADD COLUMN active_reservation_date DATE GENERATED ALWAYS AS (
    CASE WHEN status IN ('pendiente', 'confirmada') THEN reservation_date ELSE NULL END
  ) STORED AFTER updated_at,
  ADD UNIQUE KEY uniq_reservations_active_date (active_reservation_date),
  ADD KEY idx_reservations_space_name (space_name);
