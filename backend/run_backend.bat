@echo off
if not exist .venv (
  python -m venv .venv
)
.venv\Scripts\python.exe -m pip install --upgrade pip
.venv\Scripts\python.exe -m pip install -r requirements.txt
echo Starting FastAPI on http://127.0.0.1:8000
.venv\Scripts\uvicorn.exe main:app --reload --host 127.0.0.1 --port 8000
