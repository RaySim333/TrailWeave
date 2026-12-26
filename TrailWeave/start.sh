#!/bin/bash
cd "$(dirname "$0")"
PORT="${PORT:-8765}"
(
  sleep 1
  if command -v open >/dev/null 2>&1; then
    open "http://127.0.0.1:${PORT}"
  fi
) &
echo "TrailWeave running at http://127.0.0.1:${PORT} (Ctrl+C to stop)"
exec python3 -m http.server "$PORT" --bind 127.0.0.1
