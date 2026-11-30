# Xmap

A free, browser-based concept-map tool for high school and university students.

Upload PDFs, text or photos of your notes, pick a topic, and Xmap generates 3–5 editable concept maps you can export as PDF.

## Features
- Input: PDF, plain text, images (OCR via Tesseract.js)
- Two modes: technical/scientific and literary/humanities
- Topic-focused generation: 3–5 maps split into sub-topics
- Tree editor to edit, add or remove nodes
- Mind-map rendering with Mermaid
- Export all maps to a single PDF (jsPDF)
- Runs entirely in the browser

## Status
The first version relied on a cloud AI API. It stayed within the free limits while a few classmates used it, but it would have become too expensive to scale, and adding payments was too complex for a solo student, so the AI module is currently disabled. I'm rebuilding Xmap as a fully free, open-source tool with an on-device pipeline (keyword extraction + a small local model) that suggests a draft map the student then edits.

## Run locally
Clone the repo and open `index.html` in a browser, or serve the folder with any static server.

## License
MIT
