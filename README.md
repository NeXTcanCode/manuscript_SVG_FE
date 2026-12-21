# अ Akshara — Manuscript Symbol Digitizer

Turn a photograph of an unknown manuscript mark into a clean, editable SVG vector. No OCR. No forced character mapping. Human-in-the-loop correction and collaborative interpretation.

## Stack

- **React 18** — UI
- **Vite** — dev/build tooling
- **Bootstrap 5** — base CSS reset
- **Custom CSS** — typography, layout, vector editor, comparison view

## Setup

```bash
npm install
npm run dev       # local dev → http://localhost:5173
npm run build     # production build → dist/
npm run preview   # preview the build
```

## API

The app expects a backend at `localhost:5002` by default. Override with `VITE_API_URL` env var.

```bash
VITE_API_URL=https://your-backend.com npm run dev
```

Endpoints consumed:

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/api/symbols/check` | Match image against known symbols |
| POST | `/api/symbols/process` | Trace image to SVG path |
| POST | `/api/symbols` | Save corrected symbol |
| POST | `/api/symbols/:id/comments` | Add interpretation comment |

## Features

- **Upload** — drag-and-drop or file picker (PNG/JPG/WEBP)
- **Auto-trace** — image → vector path via backend
- **Vector editor** — draw corrections with pointer, zoom, reset, raw SVG edit
- **Export** — copy SVG, download SVG, download PNG (1200×1200)
- **Save & comment** — persist symbols with researcher interpretations

## Layout

```
src/
├── main.jsx       — App root, state, all components
├── styles.css     — global styles, layout, hero, stepper
├── editor.css     — vector editor & draw canvas
├── features.css   — comments, actions, library
└── compare.css    — side-by-side source/vector comparison
```
