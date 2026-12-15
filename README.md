# CHRONOS
### The Evolution of Global Economic, Industrial and Technological Leadership (1990–2024)

## Project Overview

CHRONOS is a distributed data engineering project designed to explore how global economic, industrial and technological leadership has evolved between 1990 and 2024.

The project collects data from multiple public sources, processes it through a distributed data infrastructure, and transforms it into structured datasets for analytical querying and insights.

## Objectives

- Collect historical data from multiple public websites.
- Build a distributed data lake using Hadoop HDFS.
- Process and transform raw datasets using Apache Spark.
- Design a structured database for analytical queries.
- Investigate trends in economic performance, international trade and technological innovation.
- Demonstrate distributed storage, data processing and fault tolerance.

## Data Sources

| Source | Description | Data Domain |
|---|---|---|
| Our World in Data (OWID) | Historical indicators related to innovation and research | Technological development |
| UNCTADstat | International trade data, including exports and imports | Global trade |
| UN National Accounts | National economic accounts and related indicators | Economic performance |

## Technology Stack

- **Programming:** Python
- **Distributed Storage:** Apache Hadoop HDFS
- **Distributed Processing:** Apache Spark
- **Database:** SQL
- **Data Collection:** Python-based web crawling and scraping
- **Infrastructure:** Linux, Docker, Docker Swarm and Tailscale
- **Version Control:** Git and GitHub

## Project Architecture

The project follows a multi-stage data engineering pipeline:

1. **Data Collection:** Crawl and collect data from the selected public sources.
2. **Bronze Layer:** Store the original collected datasets in HDFS.
3. **Silver Layer:** Validate, clean and transform the raw datasets.
4. **Gold Layer:** Prepare structured datasets for analytical use.
5. **Database Integration:** Load processed data into the relational database.
6. **Analytics:** Execute SQL queries to investigate historical trends and relationships.

## Repository Structure

```text
chronos-data-engineering/
├── architecture/
├── crawlers/
│   ├── owid/
│   ├── unctad/
│   └── un-national-accounts/
├── data/
├── docs/
├── evidence/
├── presentation/
├── scripts/
├── spark/
├── sql/
├── .gitignore
└── README.md
```

## Team

This project is developed collaboratively by a four-member team.

Individual responsibilities and contributions will be documented in `docs/team-contributions.md`.

## Project Documentation

Detailed documentation, infrastructure configurations, data pipeline descriptions, validation evidence and analytical outputs will be maintained in their respective directories.

## Project Status

The data collection and initial validation work has been carried out across the three data sources. Distributed processing, database integration and final analytical deliverables are being documented as the project progresses.

---

**CHRONOS — Exploring the evolution of global leadership through data engineering.**