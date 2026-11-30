-- ============================================================================
-- GRAINRISE — AUTOMATIC MONTHLY CLIMATE DATA LIFECYCLE SCHEMA (MySQL 8.4)
--
-- IMPORTANT:
--   - Execute ONLY after explicit production authorization.
--   - Does NOT alter or delete existing_grainrise_farmer_dashboard_climate_snapshots,
--     announcements, or any Farmer transaction tables.
-- ============================================================================

CREATE TABLE IF NOT EXISTS `climate_regional_datasets` (
  `dataset_id`              BIGINT UNSIGNED   NOT NULL AUTO_INCREMENT,
  `region_code`             VARCHAR(32)       NOT NULL DEFAULT 'PH_NATIONAL',
  `source_dataset`          VARCHAR(100)      NOT NULL DEFAULT 'seasonal-monthly-single-levels',
  `originating_centre`      VARCHAR(50)       NOT NULL DEFAULT 'ecmwf',
  `system_version`          VARCHAR(32)       NOT NULL DEFAULT '51',

  -- Actual Copernicus release initialization month (YYYY-MM-01) & exact 6-month coverage
  `initialization_month`    DATE              NOT NULL,
  `coverage_start_month`    DATE              NOT NULL,
  `coverage_end_month`      DATE              NOT NULL,

  -- Lifecycle status
  `status`                  ENUM('PROCESSING','CURRENT','BACKUP','FAILED','DELETE_ELIGIBLE')
                            NOT NULL DEFAULT 'PROCESSING',

  -- Deterministic MySQL 8.4 generated flags (NULL allows unlimited non-matching rows;
  -- 1 enforces strictly ONE CURRENT and ONE BACKUP per regional forecast source)
  `current_flag`            TINYINT(1)
                            GENERATED ALWAYS AS (IF(`status` = 'CURRENT', 1, NULL)) STORED,
  `backup_flag`             TINYINT(1)
                            GENERATED ALWAYS AS (IF(`status` = 'BACKUP', 1, NULL)) STORED,

  -- Validation & FAILED -> PROCESSING retry metadata
  `schema_version`          SMALLINT UNSIGNED NOT NULL DEFAULT 2,
  `is_validated`            TINYINT(1)        NOT NULL DEFAULT 0,
  `attempt_count`           SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  `last_error_code`         VARCHAR(64)       NULL,
  `last_error_message`      VARCHAR(1000)     NULL,
  `retry_after_at`          DATETIME          NULL,

  -- Dynamic spatial grid & validation summary (actual returned lat/lon & cell count)
  `grid_bounds_json`        JSON              NOT NULL,
  `grid_payload_json`       JSON              NULL,
  `validation_summary_json` JSON              NULL,

  -- Promotion, read-activity, and cleanup timestamps
  `promoted_at`             DATETIME          NULL,
  `delete_eligible_at`      DATETIME          NULL,
  `last_accessed_at`        DATETIME          NULL,
  `created_at`              DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`              TIMESTAMP         NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (`dataset_id`),
  UNIQUE KEY `uq_climate_region_init_month` (`region_code`, `source_dataset`, `initialization_month`),
  UNIQUE KEY `uq_climate_single_current` (`region_code`, `source_dataset`, `current_flag`),
  UNIQUE KEY `uq_climate_single_backup` (`region_code`, `source_dataset`, `backup_flag`),
  KEY `idx_climate_datasets_status_init` (`region_code`, `status`, `initialization_month` DESC),
  KEY `idx_climate_datasets_cleanup` (`status`, `delete_eligible_at`, `last_accessed_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


CREATE TABLE IF NOT EXISTS `climate_cds_jobs` (
  `job_id`                  BIGINT UNSIGNED   NOT NULL AUTO_INCREMENT,
  `dataset_id`              BIGINT UNSIGNED   NULL,
  `region_code`             VARCHAR(32)       NOT NULL DEFAULT 'PH_NATIONAL',
  `source_dataset`          VARCHAR(100)      NOT NULL DEFAULT 'seasonal-monthly-single-levels',
  `initialization_month`    DATE              NOT NULL,

  -- Job lifecycle status
  `status`                  ENUM('PROCESSING','COMPLETED','FAILED','DELETE_ELIGIBLE')
                            NOT NULL DEFAULT 'PROCESSING',

  -- Crash-window submission sub-state (prevents blind resubmission on expired lease)
  `submission_state`        ENUM('PENDING_SUBMIT','SUBMITTING','SUBMITTED','SUBMISSION_UNCERTAIN','FAILED')
                            NOT NULL DEFAULT 'PENDING_SUBMIT',
  `submit_attempted_at`     DATETIME          NULL,
  `reconcile_attempts`      SMALLINT UNSIGNED NOT NULL DEFAULT 0,

  -- Copernicus async job recovery & short-lived lease ownership
  `cds_request_id`          VARCHAR(128)      NULL,
  `cds_remote_status`       VARCHAR(32)       NULL,
  `lease_owner`             VARCHAR(128)      NULL,
  `lease_expires_at`        DATETIME          NULL,

  -- Deterministic MySQL 8.4 generated flag: 1 ONLY while status='PROCESSING'
  `active_flag`             TINYINT(1)
                            GENERATED ALWAYS AS (IF(`status` = 'PROCESSING', 1, NULL)) STORED,

  -- Execution & temp download tracking
  `trigger_source`          VARCHAR(32)       NOT NULL DEFAULT 'scheduler',
  `attempt_count`           SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  `temp_file_path`          VARCHAR(500)      NULL,
  `error_code`              VARCHAR(64)       NULL,
  `error_message`           VARCHAR(1000)     NULL,

  -- Lifecycle timestamps
  `started_at`              DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `last_polled_at`          DATETIME          NULL,
  `completed_at`            DATETIME          NULL,
  `delete_eligible_at`      DATETIME          NULL,
  `updated_at`              TIMESTAMP         NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (`job_id`),
  UNIQUE KEY `uq_cds_jobs_single_active` (`region_code`, `source_dataset`, `initialization_month`, `active_flag`),
  KEY `idx_cds_jobs_dataset_status` (`dataset_id`, `status`),
  KEY `idx_cds_jobs_request_id` (`cds_request_id`),
  KEY `idx_cds_jobs_lease` (`status`, `submission_state`, `lease_expires_at`),
  KEY `idx_cds_jobs_cleanup` (`status`, `completed_at`, `delete_eligible_at`),
  CONSTRAINT `fk_cds_jobs_dataset`
    FOREIGN KEY (`dataset_id`) REFERENCES `climate_regional_datasets` (`dataset_id`)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
