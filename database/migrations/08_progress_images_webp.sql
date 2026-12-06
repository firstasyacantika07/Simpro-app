-- Migrasi 08: Tabel terstruktur progress_images untuk penyimpanan dokumentasi laporan WebP & Thumbnail
CREATE TABLE IF NOT EXISTS progress_images (
    id INT AUTO_INCREMENT PRIMARY KEY,
    progress_id INT NOT NULL,
    proyek_id INT NOT NULL,
    original_name VARCHAR(255) NOT NULL,
    mime_type VARCHAR(50) NOT NULL DEFAULT 'image/webp',
    original_size INT UNSIGNED NOT NULL DEFAULT 0,
    file_size INT UNSIGNED NOT NULL DEFAULT 0,
    thumb_size INT UNSIGNED NOT NULL DEFAULT 0,
    width INT UNSIGNED NULL DEFAULT NULL,
    height INT UNSIGNED NULL DEFAULT NULL,
    file_path VARCHAR(500) NOT NULL,
    thumb_path VARCHAR(500) NOT NULL,
    created_by INT NULL DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    KEY idx_progress_images_progress (progress_id),
    KEY idx_progress_images_proyek (proyek_id),
    CONSTRAINT fk_progress_images_progress FOREIGN KEY (progress_id)
        REFERENCES progress_harian(id) ON DELETE CASCADE,
    CONSTRAINT fk_progress_images_proyek FOREIGN KEY (proyek_id)
        REFERENCES proyek(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
