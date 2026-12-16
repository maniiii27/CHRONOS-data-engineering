USE chronos;
 
-- ==========================================
-- QUERY 1
-- What are the 10 largest economies in 2024?
-- ==========================================
 
SELECT
    r.ranking,
    c.country_name,
    ROUND(o.value / 1e12, 3) AS gdp_trillion_usd
FROM country_rankings r
 
JOIN countries c
    ON r.entity_id = c.entity_id
 
JOIN observations o
    USING (entity_id, indicator_id, year, source_id)
 
WHERE r.indicator_id = 'gdp_current_usd'
    AND r.source_id = 'UN'
    AND r.year = 2024
    AND r.display_position <= 10
 
ORDER BY r.display_position;
 
 
-- ==========================================
-- QUERY 2
-- Which countries improved their economic
-- ranking the most between 1990 and 2024?
-- ==========================================
 
SELECT
    c.country_name,
    old.ranking AS rank_1990,
    recent.ranking AS rank_2024,
    old.ranking - recent.ranking AS positions_gained
 
FROM country_rankings old
 
JOIN country_rankings recent
    ON old.entity_id = recent.entity_id
    AND old.indicator_id = recent.indicator_id
    AND old.source_id = recent.source_id
 
JOIN countries c
    ON old.entity_id = c.entity_id
 
WHERE old.indicator_id = 'gdp_current_usd'
    AND old.source_id = 'UN'
    AND old.year = 1990
    AND recent.year = 2024
 
ORDER BY positions_gained DESC, c.country_name
LIMIT 15;
 
 
-- ==========================================
-- QUERY 3
-- Which economies achieved the highest
-- long-term real GDP growth?
-- ==========================================
 
SELECT
    c.country_name,
    ROUND(a.value / 1e9, 2) AS real_gdp_1990_bn,
    ROUND(b.value / 1e9, 2) AS real_gdp_2024_bn,
 
    ROUND(
        (POWER(b.value / a.value, 1.0 / 34) - 1)
        * 100, 2
    ) AS annualized_real_growth_pct
 
FROM observations a
 
JOIN observations b
    ON a.entity_id = b.entity_id
    AND a.indicator_id = b.indicator_id
    AND a.source_id = b.source_id
 
JOIN countries c
    ON a.entity_id = c.entity_id
 
WHERE a.indicator_id = 'gdp_constant_2020_usd'
    AND a.source_id = 'UN'
    AND a.year = 1990
    AND b.year = 2024
    AND a.quality_status = 'VALID'
    AND b.quality_status = 'VALID'
    AND a.value > 0
    AND b.value > 0
    AND c.include_in_country_ranking = TRUE
 
ORDER BY annualized_real_growth_pct DESC
LIMIT 15;
 
 
-- ==========================================
-- QUERY 4
-- How has the share of world GDP changed
-- for major economies?
-- ==========================================
 
WITH world_gdp AS (
 
    SELECT year, value AS world_value
 
    FROM observations
 
    WHERE entity_id = 'GLOBAL_001'
        AND indicator_id = 'gdp_current_usd'
        AND source_id = 'UN'
        AND quality_status = 'VALID'
        AND value > 0
 
)
 
SELECT
    o.year,
    c.country_name,
 
    ROUND(o.value / 1e12, 3)
        AS gdp_trillion_usd,
 
    ROUND(o.value / w.world_value * 100, 2)
        AS global_gdp_share_pct
 
FROM observations o
 
JOIN world_gdp w
    ON o.year = w.year
 
JOIN countries c
    ON o.entity_id = c.entity_id
 
WHERE o.indicator_id = 'gdp_current_usd'
    AND o.source_id = 'UN'
    AND o.quality_status = 'VALID'
    AND o.entity_id IN (
        'USA', 'CHN', 'IND', 'DEU', 'JPN'
    )
    AND o.year IN (
        1990, 2000, 2010, 2020, 2024
    )
 
ORDER BY o.year, global_gdp_share_pct DESC;
 
 
-- ==========================================
-- QUERY 5
-- Which countries experienced the most
-- years of economic contraction?
-- ==========================================
 
SELECT
    c.country_name,
 
    COUNT(*) AS available_years,
 
    SUM(
        CASE WHEN o.value < 0
        THEN 1 ELSE 0 END
    ) AS contraction_years,
 
    ROUND(
        SUM(
            CASE WHEN o.value < 0
            THEN 1 ELSE 0 END
        ) / COUNT(*) * 100, 2
    ) AS contraction_frequency_pct,
 
    ROUND(AVG(o.value), 2)
        AS average_annual_growth_pct,
 
    ROUND(MIN(o.value), 2)
        AS worst_annual_growth_pct
 
FROM observations o
 
JOIN countries c
    ON o.entity_id = c.entity_id
 
WHERE o.indicator_id = 'gdp_growth_pct'
    AND o.source_id = 'UN'
    AND o.year BETWEEN 1990 AND 2024
    AND o.quality_status = 'VALID'
    AND c.include_in_country_ranking = TRUE
 
GROUP BY c.entity_id, c.country_name
 
HAVING COUNT(*) >= 30
 
ORDER BY contraction_frequency_pct DESC
LIMIT 15;
 
 
-- ==========================================
-- QUERY 6
-- Which economies recovered their real GDP
-- to pre-pandemic levels by 2021?
-- ==========================================
 
WITH recovery AS (
 
    SELECT
        c.country_name,
 
        MAX(
            CASE WHEN o.year = 2019
            THEN o.value END
        ) AS gdp_2019,
 
        MAX(
            CASE WHEN o.year = 2020
            THEN o.value END
        ) AS gdp_2020,
 
        MAX(
            CASE WHEN o.year = 2021
            THEN o.value END
        ) AS gdp_2021
 
    FROM observations o
 
    JOIN countries c
        ON o.entity_id = c.entity_id
 
    WHERE o.indicator_id = 'gdp_constant_2020_usd'
        AND o.source_id = 'UN'
        AND o.year BETWEEN 2019 AND 2021
        AND o.quality_status = 'VALID'
        AND c.include_in_country_ranking = TRUE
 
    GROUP BY c.entity_id, c.country_name
 
)
 
SELECT
    country_name,
 
    ROUND(
        (gdp_2020 / gdp_2019 - 1) * 100, 2
    ) AS contraction_2020_pct,
 
    ROUND(
        (gdp_2021 / gdp_2020 - 1) * 100, 2
    ) AS growth_2021_pct,
 
    ROUND(
        (gdp_2021 / gdp_2019 - 1) * 100, 2
    ) AS recovery_vs_2019_pct,
 
    CASE
        WHEN gdp_2021 >= gdp_2019
        THEN 'Recovered'
        ELSE 'Not recovered'
    END AS recovery_status
 
FROM recovery
 
WHERE gdp_2019 > 0
    AND gdp_2020 > 0
    AND gdp_2021 > 0
    AND gdp_2020 < gdp_2019
 
ORDER BY recovery_vs_2019_pct DESC;
 
 
-- ==========================================
-- QUERY 7
-- Does a country's economic growth translate
-- into higher real GDP per capita?
-- ==========================================
 
WITH endpoints AS (
 
    SELECT
 
        c.country_name,
 
        MAX(CASE
            WHEN o.indicator_id = 'gdp_constant_2020_usd'
            AND o.year = 1990
            THEN o.value END) AS gdp_1990,
 
        MAX(CASE
            WHEN o.indicator_id = 'gdp_constant_2020_usd'
            AND o.year = 2024
            THEN o.value END) AS gdp_2024,
 
        MAX(CASE
            WHEN o.indicator_id =
                'gdp_per_capita_constant_2020_usd'
            AND o.year = 1990
            THEN o.value END) AS capita_1990,
 
        MAX(CASE
            WHEN o.indicator_id =
                'gdp_per_capita_constant_2020_usd'
            AND o.year = 2024
            THEN o.value END) AS capita_2024
 
    FROM observations o
 
    JOIN countries c
        ON o.entity_id = c.entity_id
 
    WHERE o.year IN (1990, 2024)
        AND o.source_id = 'UN'
        AND o.quality_status = 'VALID'
        AND c.include_in_country_ranking = TRUE
 
        AND o.indicator_id IN (
            'gdp_constant_2020_usd',
            'gdp_per_capita_constant_2020_usd'
        )
 
    GROUP BY c.entity_id, c.country_name
 
),
 
growth AS (
 
    SELECT
 
        country_name,
 
        (POWER(gdp_2024 / gdp_1990, 1.0 / 34) - 1)
            * 100 AS real_gdp_cagr,
 
        (POWER(capita_2024 / capita_1990, 1.0 / 34) - 1)
            * 100 AS real_per_capita_cagr
 
    FROM endpoints
 
    WHERE gdp_1990 > 0
        AND gdp_2024 > 0
        AND capita_1990 > 0
        AND capita_2024 > 0
 
)
 
SELECT
 
    country_name,
 
    ROUND(real_gdp_cagr, 2)
        AS real_gdp_growth_pct,
 
    ROUND(real_per_capita_cagr, 2)
        AS real_per_capita_growth_pct,
 
    ROUND(real_gdp_cagr - real_per_capita_cagr, 2)
        AS growth_gap_percentage_points,
 
    DENSE_RANK() OVER (
        ORDER BY real_per_capita_cagr DESC
    ) AS per_capita_growth_rank
 
FROM growth
 
ORDER BY per_capita_growth_rank;
