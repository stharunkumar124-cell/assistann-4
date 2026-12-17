# StudySpace AI — cleaned and connection-hardened project

React + Vite frontend and Flask + SQLite backend for PDF-grounded study chat.

## Requirements
- Python 3.10 or newer
- Node.js 18 or newer
- At least one AI provider key (OpenAI or Gemini) for AI answers

## Windows setup

### 1. Backend (Terminal 1)
```powershell
cd backend
py -m venv .venv
.venv\Scripts\activate
python -m pip install --upgrade pip
pip install -r requirements.txt
copy .env.example .env
```
Edit `backend/.env` and add your own `SECRET_KEY`, `JWT_SECRET_KEY`, and at least one provider key (`OPENAI_API_KEY` or `GEMINI_API_KEY`). Then run:
```powershell
python app.py
```
Backend health check: http://127.0.0.1:5000/api/health (should return `{"status":"ok"}`).

### 2. Frontend (Terminal 2)
```powershell
cd frontend
npm install
copy .env.example .env
npm run dev
```
Open the Vite URL shown in the terminal, usually http://localhost:5173.

## Notes
- Local frontend API default: `http://127.0.0.1:5000/api`.
- For a remote backend, set `VITE_API_URL` in `frontend/.env` to the backend API base URL, ending in `/api`, then restart Vite.
- If using Gemini, set `GEMINI_API_KEY` in `backend/.env`; the original uploaded environment did not contain this key.
- Keep all API keys and secrets in `backend/.env`, never in the React frontend.
- `.env`, virtual environments, `node_modules`, user PDFs, and the local database are intentionally excluded from this ZIP. Your original database and uploaded PDFs are not overwritten.
- PDF text extraction supports text-based PDFs. Scanned/image-only PDFs require OCR, which is not bundled.
