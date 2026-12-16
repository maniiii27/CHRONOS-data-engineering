 
USE chronos;

-- ======================================
-- 1. GEOGRAPHICAL DIMENSION
-- ======================================

CREATE TABLE IF NOT EXISTS countries (

    entity_id VARCHAR(32) PRIMARY KEY,

    source_country_name VARCHAR(255) NOT NULL,
    country_name VARCHAR(255) NOT NULL,

    iso_alpha2 CHAR(2),
    iso_alpha3 CHAR(3),
    m49_code CHAR(3),

    entity_type VARCHAR(32) NOT NULL,

    include_in_country_ranking BOOLEAN
        NOT NULL DEFAULT FALSE,

    UNIQUE KEY uq_source_country (
        source_country_name
    ),

    INDEX idx_entity_type (entity_type)

) ENGINE=InnoDB;


-- ======================================
-- 2. INDICATOR DIMENSION
-- ======================================

CREATE TABLE IF NOT EXISTS indicators (

    indicator_id VARCHAR(64) PRIMARY KEY,

    indicator_name VARCHAR(255) NOT NULL,

    category VARCHAR(32) NOT NULL,
    unit VARCHAR(32) NOT NULL,

    description TEXT

) ENGINE=InnoDB;


-- ======================================
-- 3. DATA SOURCE DIMENSION
-- ======================================

CREATE TABLE IF NOT EXISTS sources (

    source_id VARCHAR(32) PRIMARY KEY,

    source_name VARCHAR(255) NOT NULL,

    source_url VARCHAR(1000) NOT NULL,

    collection_method VARCHAR(64)

) ENGINE=InnoDB;


-- ======================================
-- 4. ECONOMIC OBSERVATIONS
-- ======================================

CREATE TABLE IF NOT EXISTS observations (

    entity_id VARCHAR(32) NOT NULL,

    indicator_id VARCHAR(64) NOT NULL,

    year SMALLINT NOT NULL,

    source_id VARCHAR(32) NOT NULL,

    value DOUBLE,

    unit VARCHAR(32),

    value_raw VARCHAR(255),
    unit_raw VARCHAR(32),

    quality_status VARCHAR(40) NOT NULL,

    source_file VARCHAR(1000),

    scraped_at DATETIME(6),

    processed_at DATETIME(6),

    PRIMARY KEY (
        entity_id,
        indicator_id,
        year,
        source_id
    ),

    CONSTRAINT fk_obs_country
        FOREIGN KEY (entity_id)
        REFERENCES countries(entity_id),

    CONSTRAINT fk_obs_indicator
        FOREIGN KEY (indicator_id)
        REFERENCES indicators(indicator_id),

    CONSTRAINT fk_obs_source
        FOREIGN KEY (source_id)
        REFERENCES sources(source_id),

    INDEX idx_obs_indicator_year (
        indicator_id, year
    ),

    INDEX idx_obs_country_year (
        entity_id, year
    ),

    INDEX idx_obs_quality (
        quality_status
    ),

    CONSTRAINT chk_obs_year
        CHECK (year BETWEEN 1900 AND 2100)

) ENGINE=InnoDB;


-- ======================================
-- 5. ANALYTICAL COUNTRY RANKINGS
-- ======================================

CREATE TABLE IF NOT EXISTS country_rankings (

    entity_id VARCHAR(32) NOT NULL,

    indicator_id VARCHAR(64) NOT NULL,

    year SMALLINT NOT NULL,

    source_id VARCHAR(32) NOT NULL,

    ranking INT NOT NULL,

    display_position INT NOT NULL,

    previous_rank INT,

    previous_year SMALLINT,

    rank_change INT,

    processed_at DATETIME(6),

    PRIMARY KEY (
        entity_id,
        indicator_id,
        year,
        source_id
    ),

    CONSTRAINT fk_rank_observation
        FOREIGN KEY (
            entity_id,
            indicator_id,
            year,
            source_id
        )
        REFERENCES observations (
            entity_id,
            indicator_id,
            year,
            source_id
        ),

    INDEX idx_annual_rank (
        indicator_id,
        year,
        ranking
    ),

    INDEX idx_rank_change (
        indicator_id,
        year,
        rank_change
    ),

    CONSTRAINT chk_ranking
        CHECK (ranking > 0),

    CONSTRAINT chk_position
        CHECK (display_position > 0)

) ENGINE=InnoDB;


-- ======================================
-- VERIFICATION
-- ======================================

SHOW TABLES;
 
