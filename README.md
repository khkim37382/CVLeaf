# ResumeLeaf AI v2

A Chrome extension plus local Node backend that adds an AI resume assistant to Overleaf.

## What is improved in v2

- cleaner floating UI
- settings popup for backend URL and default mode
- selection capture plus current-line grab
- replace-in-editor fallback logic
- 3-variation generation mode
- stronger LaTeX-safe prompting
- fallback mode even without an API key

## Folder structure

- `extension/` Chrome extension files
- `backend/` local API server

## Setup

### 1) Backend

```bash
cd backend
npm install
cp .env.example .env
```

Put your API key into `.env`.

Then run:

```bash
npm run dev
```

Server runs by default at:

```bash
http://localhost:8787
```

You can test it at:

```bash
http://localhost:8787/health
```

### 2) Load extension

- Open Chrome
- Go to `chrome://extensions`
- Turn on **Developer mode**
- Click **Load unpacked**
- Select the `extension/` folder

### 3) Use in Overleaf

- Open your Overleaf project
- Click the green **AI** button in the lower-right
- Highlight a bullet and click **Capture Selection**
- Choose a mode
- Click **Generate** or **Get 3 Variations**
- Use **Replace in editor** or **Copy**

## Notes

- Overleaf editor internals can vary, so direct replacement is best-effort.
- If direct replacement misses, the extension copies the result so you can paste manually.
- The backend has a fallback rewrite mode if no API key is set.

## Good next upgrades

- detect `\item` bullets automatically
- compile-PDF based overflow estimation
- side-by-side diff view
- save favorite rewrites
- job-description keyword matching score
