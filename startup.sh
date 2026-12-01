#!/bin/sh
set -eu
cd /workspace
node scripts/preview.mjs stop || true

# A restored dev server can answer on :8080 while its /proc fds are hidden,
# so the preview stays on "No dev server detected yet". Only a process started
# in this boot is visible. Recycle when the proxy is up but blind.

detected() {
  curl -sf --max-time 2 http://127.0.0.1:6015/__control/preview-state 2>/dev/null \
    | grep -q '"server_running":true'
}

stop_dev() {
  for p in /proc/[0-9]*; do
    [ -r "$p/cmdline" ] || continue
    cmd=$(tr '\0' ' ' < "$p/cmdline" 2>/dev/null || true)
    case "$cmd" in
      *vite\ dev*|*"npm run dev"*)
        kill -9 "$(basename "$p")" 2>/dev/null || true
        ;;
    esac
  done
}

wait_down() {
  i=0
  while [ "$i" -lt 25 ]; do
    if ! curl -sf -o /dev/null --max-time 1 http://127.0.0.1:8080/; then
      return 0
    fi
    i=$((i + 1))
    sleep 0.2
  done
  return 1
}

start_dev() {
  if curl -sf -o /dev/null --max-time 1 http://127.0.0.1:8080/; then
    return 0
  fi
  npm run dev >>/tmp/app-startup.log 2>&1 &
}

if detected; then
  exit 0
fi

if curl -sf -o /dev/null --max-time 1 http://127.0.0.1:8080/; then
  stop_dev
  wait_down || true
fi
start_dev

# The preview proxy often starts after this script. Confirm once it is up,
# and recycle a single time if it still cannot see the server.
if [ -f /tmp/preview-reattach.pid ]; then
  old=$(cat /tmp/preview-reattach.pid 2>/dev/null || true)
  if [ -n "$old" ]; then
    kill "$old" 2>/dev/null || true
  fi
fi
(
  i=0
  while [ "$i" -lt 40 ]; do
    if detected; then
      exit 0
    fi
    if curl -sf -o /dev/null --max-time 1 http://127.0.0.1:6015/__control/healthz; then
      break
    fi
    i=$((i + 1))
    sleep 0.25
  done
  # Discovery needs a few seconds after listen.
  i=0
  while [ "$i" -lt 16 ]; do
    if detected; then
      exit 0
    fi
    i=$((i + 1))
    sleep 0.4
  done
  if ! detected; then
    stop_dev
    wait_down || true
    start_dev
  fi
) >>/tmp/app-startup.log 2>&1 &
echo $! >/tmp/preview-reattach.pid
exit 0
