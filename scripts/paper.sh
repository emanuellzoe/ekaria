#!/bin/zsh
# Kontrol agent paper (devnet) yang berjalan di latar belakang lewat `screen`.
#   scripts/paper.sh start   jalankan agent + cegah Mac tidur selama agent hidup
#   scripts/paper.sh stop    hentikan agent dengan rapi
#   scripts/paper.sh status  cek proses dan jumlah keputusan
#   scripts/paper.sh log     ikuti log
set -u
ROOT="${0:A:h:h}"
AGENT_DIR="$ROOT/apps/agent"
LOG="$AGENT_DIR/data/paper.log"
PORT=8788

agent_pids() { pgrep -f "tsx.*src/index.ts" || true; }

case "${1:-status}" in
  start)
    if [[ -n "$(agent_pids)" ]]; then echo "agent sudah jalan"; exit 0; fi
    mkdir -p "$AGENT_DIR/data"
    cd "$AGENT_DIR"
    screen -dmS ekaria-agent zsh -c "API_PORT=$PORT DB_PATH=./data/paper.db RUN_MODE=paper npx tsx --env-file-if-exists=../../.env src/index.ts >> data/paper.log 2>&1"
    sleep 3
    pid=$(screen -ls | awk '/\.ekaria-agent\t/ {split($1,a,"."); print a[1]}')
    [[ -n "$pid" ]] && screen -dmS ekaria-awake caffeinate -is -w "$pid"
    echo "agent dimulai (screen: ekaria-agent, cegah tidur: ekaria-awake)"
    ;;
  stop)
    pids=$(agent_pids)
    [[ -n "$pids" ]] && kill -TERM ${=pids} 2>/dev/null
    for _ in {1..20}; do [[ -z "$(agent_pids)" ]] && break; sleep 1; done
    screen -S ekaria-agent -X quit 2>/dev/null
    screen -S ekaria-awake -X quit 2>/dev/null
    [[ -z "$(agent_pids)" ]] && echo "agent berhenti" || echo "agent belum berhenti: $(agent_pids)"
    ;;
  status)
    [[ -n "$(agent_pids)" ]] && echo "proses: jalan" || echo "proses: mati"
    curl -s -m 5 "http://127.0.0.1:$PORT/stats" && echo || echo "API tidak menjawab"
    ;;
  log)
    tail -f "$LOG"
    ;;
  *)
    echo "pakai: $0 {start|stop|status|log}"; exit 1
    ;;
esac
