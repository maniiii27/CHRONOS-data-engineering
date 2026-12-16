
# CHRONOS Dashboard

The CHRONOS dashboard is the interactive analytical interface for exploring global economic, international trade and technological innovation indicators.

## Technology Stack

- Frontend: React, JavaScript and Vite
- Backend: Python and FastAPI
- Database: Centralised MySQL

## Project Structure

- `app.py` – FastAPI backend application
- `frontend/` – React and Vite frontend
- `requirements.txt` – Python dependencies

## Running the Backend

```bash
pip install -r requirements.txt
uvicorn app:app --host 0.0.0.0 --port 8000
```

## Running the Frontend

```bash
cd frontend
npm install
npm run dev
```

The dashboard connects to the centralised CHRONOS MySQL database. Configure database credentials using environment variables. Never commit passwords, tokens or `.env` files.
