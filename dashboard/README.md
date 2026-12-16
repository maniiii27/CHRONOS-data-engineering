# CHRONOS Dashboard

The CHRONOS dashboard is the interactive analytical interface for exploring global economic, international trade and technological innovation indicators.

## Technology Stack

- Frontend: React, JavaScript and Vite
- Backend: Python and FastAPI
- Database: Centralised MySQL

## Project Structure

- `frontend/` – React and Vite frontend
- `backend/app.py` – FastAPI backend application
- `backend/requirements.txt` – Python dependencies

## Running the Backend

```bash
cd backend
pip install -r requirements.txt
uvicorn app:app --host 0.0.0.0 --port 8000
