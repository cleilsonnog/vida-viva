#!/usr/bin/env bash
# Backup automático (o timer do systemd chama este script; para instalar: scripts/backup-auto-instalar.sh).
# Uso manual: scripts/backup-auto.sh        → produção (npm run db:backup:neon, lê só o .env.neon)
#             scripts/backup-auto.sh demo   → banco do .env (para testar)
# Registro em backups/auto.log e aviso na área de trabalho (deu certo ou FALHOU).
set -uo pipefail
cd "$(dirname "$0")/.."

mkdir -p backups && chmod 700 backups
LOG=backups/auto.log
log() { echo "$(date '+%F %T') $*" | tee -a "$LOG"; }
notify() { command -v notify-send >/dev/null && notify-send -a "Vida Viva" "$@" 2>/dev/null || true; }

if [ "${1:-neon}" = demo ]; then cmd=(npm run --silent db:backup); else cmd=(npm run --silent db:backup:neon); fi

# Sem pg_dump 18 na máquina, o backup.ts usa o Docker. Liga o Docker Desktop se estiver desligado e,
# no fim, desliga de novo (só se foi este script que ligou).
started_docker=0
if ! pg_dump --version 2>/dev/null | grep -qE ' (1[89]|[2-9][0-9])\.'; then
  if ! docker info >/dev/null 2>&1; then
    log "Ligando o Docker Desktop…"
    systemctl --user start docker-desktop && started_docker=1
    for _ in $(seq 1 60); do docker info >/dev/null 2>&1 && break; sleep 3; done
  fi
fi

# Até 3 tentativas: a Neon pode estar acordando ou a internet pode oscilar.
ok=0
for tentativa in 1 2 3; do
  if out=$("${cmd[@]}" 2>&1); then ok=1; break; fi
  log "Tentativa $tentativa falhou."
  echo "$out" >>"$LOG"
  [ "$tentativa" -lt 3 ] && sleep 60
done

[ "$started_docker" = 1 ] && systemctl --user stop docker-desktop

if [ "$ok" = 1 ]; then
  file=$(grep -o 'backups/[^ ]*\.dump' <<<"$out" | head -1)
  log "OK: $file"
  notify "Backup do Vida Viva feito" "$file"
else
  log "FALHOU depois de 3 tentativas."
  notify -u critical "Backup do Vida Viva FALHOU" "Veja backups/auto.log e rode: npm run db:backup:neon"
  exit 1
fi
