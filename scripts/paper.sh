#!/bin/zsh
# Control the paper-mode (devnet) agent running in the background under `screen`.
#   scripts/paper.sh start   start the agent and keep the Mac awake while it runs
#   scripts/paper.sh stop    stop the agent gracefully
#   scripts/paper.sh status  show process state and decision count
#   scripts/paper.sh log     follow the log
set -u
ROOT="${0:A:h:h}"
AGENT_DIR="$ROOT/apps/agent"
LOG="$AGENT_DIR/data/paper.log"
PORT=8788

agent_pids() { pgrep -f "tsx.*src/index.ts" || true; }

case "${1:-status}" in
  start)
    if [[ -n "$(agent_pids)" ]]; then echo "agent is already running"; exit 0; fi
    mkdir -p "$AGENT_DIR/data"
    cd "$AGENT_DIR"
    screen -dmS ekaria-agent zsh -c "API_PORT=$PORT DB_PATH=./data/paper.db RUN_MODE=paper npx tsx --env-file-if-exists=../../.env src/index.ts >> data/paper.log 2>&1"
    sleep 3
    pid=$(screen -ls | awk '/\.ekaria-agent\t/ {split($1,a,"."); print a[1]}')
    [[ -n "$pid" ]] && screen -dmS ekaria-awake caffeinate -is -w "$pid"
    echo "agent started (screen: ekaria-agent, keep-awake: ekaria-awake)"
    ;;
  stop)
    pids=$(agent_pids)
    [[ -n "$pids" ]] && kill -TERM ${=pids} 2>/dev/null
    for _ in {1..20}; do [[ -z "$(agent_pids)" ]] && break; sleep 1; done
    screen -S ekaria-agent -X quit 2>/dev/null
    screen -S ekaria-awake -X quit 2>/dev/null
    [[ -z "$(agent_pids)" ]] && echo "agent stopped" || echo "agent still running: $(agent_pids)"
    ;;
  status)
    [[ -n "$(agent_pids)" ]] && echo "process: running" || echo "process: stopped"
    curl -s -m 5 "http://127.0.0.1:$PORT/stats" && echo || echo "API not responding"
    ;;
  log)
    tail -f "$LOG"
    ;;
  *)
    echo "usage: $0 {start|stop|status|log}"; exit 1
    ;;
esac
