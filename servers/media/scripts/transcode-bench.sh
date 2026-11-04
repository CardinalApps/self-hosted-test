#!/usr/bin/env bash
#
# Runs a second Media Server for the transcoding test bench, beside the dev stack and sharing
# nothing with it: its own port, and a copy of the dev data directory under a scratch HOME (the
# data directory and the SQLite database both live under $HOME/.config). Media is read from the
# same MOVIES_DIR and TV_DIR as the main server, read only.
#
#   servers/media/scripts/transcode-bench.sh          build, then start (copies the data once)
#   servers/media/scripts/transcode-bench.sh --fresh  copy the dev data again first
#   servers/media/scripts/transcode-bench.sh --stop   stop it
#
# Then open http://localhost:3081/api/v1/transcode/bench

set -euo pipefail

PORT="${TRANSCODE_BENCH_PORT:-3081}"
SCRATCH="${TRANSCODE_BENCH_HOME:-$HOME/.cache/redwood-transcode/home}"
SOURCE_DATA="$HOME/.config/cardinal-media-server-dev"
DATA="$SCRATCH/.config/cardinal-media-server-dev"
PIDFILE="$SCRATCH/bench.pid"
LOG="$SCRATCH/bench.log"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RUN=(mise exec node@22 pnpm@10.11.0 --)

stop() {
  if [[ -f "$PIDFILE" ]] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then
    kill "$(cat "$PIDFILE")"
    echo "Stopped the bench server (pid $(cat "$PIDFILE"))."
  fi
  rm -f "$PIDFILE"
}

if [[ "${1:-}" == "--stop" ]]; then
  stop
  exit 0
fi

if [[ "$PORT" == "3080" ]]; then
  echo "Refusing to use 3080, the shared dev server's port." >&2
  exit 1
fi

stop

if [[ "${1:-}" == "--fresh" || ! -f "$DATA/db/cardinal-media-server.sqlite3.db" ]]; then
  echo "Copying $SOURCE_DATA into $DATA"
  rm -rf "$DATA"
  mkdir -p "$DATA/db"
  cp -a "$SOURCE_DATA/signing_secret_DO_NOT_SHARE" "$DATA/"
  # .backup is consistent even while the dev server is writing
  sqlite3 "$SOURCE_DATA/db/cardinal-media-server.sqlite3.db" ".backup '$DATA/db/cardinal-media-server.sqlite3.db'"
fi

cd "$HERE"
[[ -d bin/ffmpeg ]] || "${RUN[@]}" node scripts/ffmpeg.mjs fetch
"${RUN[@]}" pnpm exec nest build

# HOME is changed for the server alone, so mise keeps using the real one
CARDINAL_MEDIA_SERVER_PORT="$PORT" nohup "${RUN[@]}" env HOME="$SCRATCH" node --enable-source-maps dist/main > "$LOG" 2>&1 &
echo $! > "$PIDFILE"

for _ in $(seq 1 60); do
  if curl -s -o /dev/null "http://localhost:$PORT/api/v1/instance"; then
    echo "Bench server up on :$PORT (log: $LOG)"
    echo "Open http://localhost:$PORT/api/v1/transcode/bench"
    exit 0
  fi
  sleep 1
done

echo "The bench server did not come up; see $LOG" >&2
exit 1
