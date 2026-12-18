#!/bin/sh
set -eu

echo "[CloudDS] Applying database migrations..."
python -m flask --app wsgi db upgrade
echo "[CloudDS] Seeding default storage plans..."
python -m flask --app wsgi seed-plans
echo "[CloudDS] Waiting for authenticated Garage access..."
python -m app.utils.storage_probe --wait 120 --roundtrip
echo "[CloudDS] Launching Gunicorn..."
# Trust the internal reverse proxy's Host; keep local demo HTTP-only.
exec gunicorn --bind 0.0.0.0:8000 --workers 2 --timeout 180 wsgi:app
