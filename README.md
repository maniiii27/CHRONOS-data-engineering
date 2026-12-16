<h1 align="center">CHRONOS</h1>

<h3 align="center">
  The Evolution of Global Economic, Industrial and Technological Leadership (1990–2024)
</h3>

<p align="center">
  <strong>A Distributed Data Engineering Platform for Exploring Global Economic, Trade and Innovation Trends</strong>
</p>

<p align="center">
  Distributed Data Engineering | Hadoop | Spark | MySQL | React
</p>


---

## 1. Project Overview

CHRONOS is a distributed data engineering and analytics project designed to investigate how global economic, industrial and technological leadership has evolved across countries between 1990 and 2024.

The project collects historical data from multiple international public data sources, processes it through a distributed data infrastructure, and transforms it into structured analytical datasets. These datasets are stored in a centralised relational database and exposed through an interactive dashboard.

CHRONOS combines web crawling, distributed storage, big data processing, data quality management, database engineering and interactive visualisation into an end-to-end data pipeline.

## 2. Project Objectives

- Collect historical economic, trade and technological innovation data from public sources.
- Develop web crawlers to extract data from dynamic websites.
- Establish a distributed data lake using Hadoop HDFS.
- Implement a Bronze–Silver–Gold data processing architecture.
- Use Apache Spark for distributed data transformation and validation.
- Design and populate a relational database for analytical querying.
- Develop an API layer to expose processed data.
- Build an interactive dashboard for exploring historical trends and relationships.
- Demonstrate distributed storage, processing and fault-tolerance concepts.

## 3. Data Sources

CHRONOS integrates information from three major international data sources.

| Data Source | Data Domain | Key Information |
|---|---|---|
| UN National Accounts | Economic performance | GDP and national economic indicators |
| UNCTADstat | International trade | Merchandise exports and imports |
| Our World in Data (OWID) | Technological innovation | Patents, research expenditure and scientific publications |

The collected indicators support comparisons across countries and historical periods.

## 4. Technology Stack

| Component | Technologies |
|---|---|
| Programming | Python, JavaScript, SQL |
| Web Crawling | Selenium, Python |
| Distributed Storage | Hadoop HDFS |
| Resource Management | Hadoop YARN |
| Distributed Processing | Apache Spark, PySpark |
| Database | MySQL |
| Backend | Python, FastAPI |
| Frontend | React, Vite, JavaScript |
| Visualisation | Plotly.js |
| Infrastructure | Ubuntu, Docker, Docker Swarm, Tailscale |
| Version Control | Git, GitHub |

## 5. System Architecture

CHRONOS follows a distributed, multi-stage data engineering architecture.

### End-to-End Data Pipeline

```text
        PUBLIC DATA SOURCES
   ┌──────────┬──────────┬──────────┐
   │ UN       │ UNCTAD   │   OWID   │
   │ National │  Trade  │ Innovation│
   │ Accounts│  Data   │   Data   │
   └──────────┴──────────┴──────────┘
                |
                v
       PYTHON WEB CRAWLERS
         Selenium / Python
                |
                v
       HADOOP DISTRIBUTED
           FILE SYSTEM
             (HDFS)
                |
                v
       ┌───────────────────┐
       │   BRONZE LAYER    │
       │  Raw Collected    │
       │      Data         │
       └───────────────────┘
                |
                v
       ┌───────────────────┐
       │   SILVER LAYER    │
       │ Cleaning,         │
       │ Validation and   │
       │ Harmonisation    │
       └───────────────────┘
                |
                v
       ┌───────────────────┐
       │    GOLD LAYER     │
       │ Analytical and   │
       │ Aggregated Data  │
       └───────────────────┘
                |
                v
         CENTRAL MYSQL
            DATABASE
                |
                v
          FASTAPI BACKEND
                |
                v
        REACT ANALYTICAL
            DASHBOARD
```

### Data Processing Layers

**Bronze Layer – Raw Data**

Original collected datasets are stored in HDFS, preserving the source data for subsequent processing.

**Silver Layer – Cleaned Data**

Data is processed using Spark to handle missing values, standardise country identifiers, validate records and harmonise historical observations.

**Gold Layer – Analytical Data**

Processed datasets are transformed into structured analytical outputs suitable for database ingestion, aggregation and business queries.

**Database and Analytics**

Gold-layer datasets are loaded into MySQL. The FastAPI backend provides data access to the React dashboard, enabling interactive exploration and analysis.

## 6. Distributed Infrastructure

The project uses a distributed environment built using five Ubuntu machines connected through Tailscale.

The infrastructure incorporates:

- Hadoop HDFS for distributed data storage.
- Hadoop YARN for cluster resource management.
- Apache Spark for distributed processing.
- Docker and Docker Swarm for containerised services.
- MySQL for centralised analytical storage.
- FastAPI and React for application-level access and visualisation.

The distributed architecture allows data collection, storage and processing to operate across multiple machines.

## 7. Interactive Analytical Dashboard

The CHRONOS dashboard provides an interface for exploring historical economic, trade and innovation indicators.

**Dashboard technology:**
- React and Vite frontend.
- FastAPI backend.
- MySQL database.
- Plotly.js visualisations.
- Axios for API communication.

**Analytical modules include:**

- Global Intelligence
- Economic Performance
- International Trade
- Technological Innovation
- GDP Impact Analysis
- Correlation Analysis
- Data Quality Analysis

These modules support country-level comparisons, historical trend exploration, indicator analysis and data quality assessment.

## 8. Analytical Indicators

The project explores multiple dimensions of global development.

| Domain | Example Indicators |
|---|---|
| Economy | GDP, GDP per capita |
| Trade | Merchandise exports, merchandise imports |
| Innovation | Patent applications, patents per million people |
| Research | Research expenditure, scientific publications |

Derived indicators include:

**Trade Balance**

```text
Trade Balance = Exports - Imports
```

**Trade Openness**

```text
Trade Openness (%) =
((Exports + Imports) / GDP) × 100
```

**Exports per Capita**

```text
Exports per Capita = Exports / Population
```

These indicators help compare economic scale, trade integration and technological development across countries.

## 9. Repository Structure

```text
CHRONOS-data-engineering/
│
├── architecture/
│   └── cluster-configuration/
│       ├── config/
│       ├── Dockerfile
│       ├── cluster.yml
│       └── docker-compose.yml
│
├── crawlers/
│   ├── owid/
│   ├── unctad/
│   └── un-national-accounts/
│
├── dashboard/
│   ├── backend/
│   │   ├── app.py
│   │   └── requirements.txt
│   │
│   └── frontend/
│       ├── src/
│       ├── package.json
│       └── vite.config.js
│
├── data/
│   ├── reference/
│   └── samples/
│
├── docs/
│
├── evidence/
│   ├── dashboard/
│   ├── execution-summaries/
│   ├── infrastructure/
│   ├── mongodb/
│   ├── mysql/
│   ├── scraping/
│   └── spark/
│
├── mongodb/
│   ├── configuration/
│   ├── failover/
│   └── ingestion/
│
├── presentation/
│
├── scripts/
│   ├── infrastructure/
│   ├── ingestion/
│   └── validation/
│
├── spark/
│   ├── bronze_to_silver/
│   └── silver_to_gold/
│
├── sql/
│   ├── ingestion/
│   ├── queries/
│   └── schema/
│
├── .gitignore
└── README.md
```

## 10. Getting Started

### Prerequisites

- Python 3
- Node.js and npm
- MySQL
- Hadoop and HDFS
- Apache Spark
- Access to the configured project infrastructure

### Clone the Repository

```bash
git clone https://github.com/maniiii27/CHRONOS-data-engineering.git

cd CHRONOS-data-engineering
```

### Backend Setup

```bash
cd dashboard/backend

python -m venv venv

source venv/bin/activate

pip install -r requirements.txt
```

Configure the required database connection settings before starting the API.

Run the backend:

```bash
uvicorn app:app --host 0.0.0.0 --port 8000
```

### Frontend Setup

Open another terminal:

```bash
cd dashboard/frontend

npm install

npm run dev
```

To create a production build:

```bash
npm run build
```

### Database Setup

The database schema and ingestion scripts are available under:

```text
sql/schema/
sql/ingestion/
```

The SQL business queries are available under:

```text
sql/queries/
```

Configure the MySQL connection before executing the ingestion scripts.

**Note:** Distributed infrastructure, HDFS ingestion and Spark processing require the configured cluster environment and its corresponding configuration files.

## 11. Team Contributions

CHRONOS was developed collaboratively by a four-member team, with responsibilities distributed across infrastructure, data engineering, database development and application development.

| Team Member | Primary Responsibilities |
|---|---|
| Jeetu Chaudhary | Distributed infrastructure, Hadoop cluster and UN National Accounts data processing |
| Mani Mehndiratta | UNCTADstat and OWID crawling, data validation, country harmonisation, Spark processing and repository management |
| Jaya Sankara Mangapati | MySQL database design, data integration and SQL analytics |
| Aishwarya Mahesh | React dashboard, FastAPI integration and interactive visualisations |

## 12. Learning Outcomes

The project demonstrates practical implementation of:

- Distributed data storage and processing.
- Web crawling and automated data collection.
- Data quality assessment and validation.
- Country-level data harmonisation.
- Apache Spark transformations.
- Relational database design and ingestion.
- REST API development.
- Interactive analytical dashboard development.
- Collaborative development using Git and GitHub.

## 13. Project Scope and Limitations

The analysis depends on the availability, consistency and historical coverage of the underlying public data sources.

Differences in country definitions, historical boundaries, reporting periods and indicator availability can affect direct comparisons.

Correlation analysis identifies statistical relationships and should not be interpreted as proof of causation.

## 14. Repository

**GitHub:** [CHRONOS – Data Engineering](https://github.com/maniiii27/CHRONOS-data-engineering)

---

<p align="center">
  <strong>CHRONOS — Exploring the Evolution of Global Leadership Through Data.</strong>
</p>
