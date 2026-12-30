# Bhasha AI — Indian Language Translator

**Every language. One connection.**

Bhasha AI is a modern, beginner-friendly Flask web application that translates English, Kannada, and 12 other Indian languages using **Google Gemini AI** (`google-genai`) as the primary engine, with **`deep-translator`** as an automatic fallback.

---

## Features
- Primary AI translation powered by **Google Gemini API** (`gemini-3.8-flash` by default, configurable in `.env`)
- Automatic fallback to **Google Translator (`deep-translator`)** when enabled and Gemini is unavailable
- Transparent engine badge showing whether **Gemini AI** or **Google Translator (Fallback)** produced each result
- 14 supported languages: English, Kannada, Hindi, Tamil, Telugu, Malayalam, Marathi, Bengali, Gujarati, Punjabi, Urdu (RTL), Odia, Assamese, and Konkani
- Preserves paragraphs and blank lines (up to 1,000 characters)
- Dark/light theme toggle, swap languages with animation, copy toast, live character counter, and `Ctrl + Enter` shortcut
- No database, no React, no external frontend frameworks

---

## Project Structure
```text
Indian-Language-Translator/
├── app.py
├── .env
├── .env.example
├── .gitignore
├── requirements.txt
├── README.md
├── templates/
│   └── index.html
└── static/
    ├── style.css
    └── script.js
```

---

## Windows Setup Instructions

### Step 1: Create virtual environment
```bash
python -m venv venv
```

### Step 2: Activate environment
For PowerShell:
```powershell
venv\Scripts\Activate.ps1
```

For CMD:
```cmd
venv\Scripts\activate.bat
```

*(Note: If this folder already has `.venv`, you can activate it with `.venv\Scripts\Activate.ps1` instead.)*

### Step 3: Install dependencies
```bash
python -m pip install -r requirements.txt
```

### Step 4: Get and add your Gemini API key
1. Get a Gemini API key from Google AI Studio: https://aistudio.google.com/app/apikey
2. Open `.env` in this folder and paste your key:
```env
GEMINI_API_KEY=your_actual_api_key
GEMINI_MODEL=gemini-3.8-flash
ENABLE_FALLBACK=true
```
> **Note:** Model availability, quotas, and billing depend on your Google account. You can change `GEMINI_MODEL` in `.env` at any time without editing Python code.

### Step 5: Run application
```bash
python app.py
```

Open your browser and go to:
```text
http://127.0.0.1:5000
```

---

## Security & Privacy Notes
- Keep your `GEMINI_API_KEY` **only** inside `.env`. Never place it in HTML, JavaScript, or commit `.env` to Git (`.gitignore` already excludes `.env`).
- `.env` is intended for **local development**. For production hosting, store secrets in your server's secure environment variables.
- Translation requests send the text you submit to an external provider (Google Gemini API or Google Translator fallback). Avoid submitting confidential or sensitive personal information.
- The `/health` endpoint returns safe configuration status only (`status`, `gemini_configured`, `model`, `fallback_enabled`, `connectivity_checked`) and never exposes your API key.

---

## Known Limitations
- The fallback engine (`deep-translator`) uses an unofficial Google Translate endpoint and may hit HTTP `429` rate limits on shared networks. Configuring a valid `GEMINI_API_KEY` provides the most reliable and accurate translations.
- Python 3.9 on Windows requires `cryptography==41.0.7` (pinned in `requirements.txt`) to avoid a DLL import issue with `google-auth`. Upgrading to Python 3.10+ is recommended for future updates.
