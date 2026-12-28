CREATE TABLE IF NOT EXISTS user_session_status (
  user_id BIGINT UNSIGNED NOT NULL,
  event_type VARCHAR(32) NOT NULL,
  message VARCHAR(255) NOT NULL,
  endpoint VARCHAR(160) NOT NULL,
  http_status SMALLINT UNSIGNED NOT NULL,
  last_event_at DATETIME NOT NULL,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_user_session_status_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON UPDATE CASCADE
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
