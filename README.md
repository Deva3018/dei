# Strike Replay

A browser-based index chart replay and paper-trading simulation platform built with **React 18**, **TypeScript**, **Vite**, **Lightweight Charts**, and **Lucide React**.

## Features
- **Interactive Charting:** Candlestick, Line, Area, and Bar charts with 1m, 2m, 3m, and 5m timeframes, crosshair OHLC readout, fit-content, latest candle, and fullscreen controls.
- **CSV Upload & Replay:** Built-in sample OHLCV dataset plus CSV uploader with timestamp parsing, sorting, deduplication, and playback controls (0.5x–8x).
- **Paper Trading & P&L:** Slide-in Trade drawer with Stop Loss / Target, automatic SL/TP triggers during replay, realized/unrealized/total P&L, equity deviation, and CSV trade history export.
- **Persistence:** Starting balance, open positions, trade history, journal notes, strategies, and settings are persisted in `localStorage` with safe error recovery.
- **Resilience:** Includes a React `ErrorBoundary` and chart initialization fallback UI so runtime issues never result in a blank/black screen.

## Local Development
```bash
npm install
npm run dev
```

## Production Build
```bash
npm run build
npm run preview
```

## GitHub Pages Deployment
This repository includes `.github/workflows/deploy.yml` and uses `base: './'` in `vite.config.ts`.
Push to the `main` branch and enable **Settings → Pages → Build and deployment → GitHub Actions** in your GitHub repository.
