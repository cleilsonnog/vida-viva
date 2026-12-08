#!/usr/bin/env bash
# Agenda o backup automático da produção nesta máquina (timer do systemd do usuário, sem sudo).
# Roda todo dia às 07:00 e às 22:00. Se o computador estiver desligado ou suspenso no horário,
# roda assim que ele voltar (Persistent). Precisa do computador ligado e com o usuário logado.
#
#   scripts/backup-auto-instalar.sh            instala (ou atualiza)
#   scripts/backup-auto-instalar.sh --remover  desliga e apaga o agendamento
#
# Ver os próximos horários: systemctl --user list-timers vidaviva-backup.timer
# Rodar agora:              systemctl --user start vidaviva-backup.service
# Registro:                 backups/auto.log
set -euo pipefail
units="$HOME/.config/systemd/user"

if [ "${1:-}" = --remover ]; then
  systemctl --user disable --now vidaviva-backup.timer 2>/dev/null || true
  rm -f "$units/vidaviva-backup.timer" "$units/vidaviva-backup.service"
  systemctl --user daemon-reload
  echo "Backup automático removido."
  exit 0
fi

dir="$(cd "$(dirname "$0")/.." && pwd)"
[ -f "$dir/.env.neon" ] || { echo "Falta o arquivo .env.neon em $dir" >&2; exit 1; }
# O systemd não carrega o nvm: grava no serviço a pasta do node/npm usados agora.
node_dir="$(dirname "$(command -v node)")"
chmod +x "$dir/scripts/backup-auto.sh"
mkdir -p "$units"

cat >"$units/vidaviva-backup.service" <<EOF
[Unit]
Description=Vida Viva: backup da produção (Neon)
Wants=network-online.target
After=network-online.target

[Service]
Type=oneshot
WorkingDirectory=$dir
Environment=PATH=$node_dir:/usr/local/bin:/usr/bin:/bin
ExecStart=$dir/scripts/backup-auto.sh
EOF

cat >"$units/vidaviva-backup.timer" <<EOF
[Unit]
Description=Vida Viva: backup da produção às 07:00 e às 22:00

[Timer]
OnCalendar=*-*-* 07:00:00
OnCalendar=*-*-* 22:00:00
Persistent=true

[Install]
WantedBy=timers.target
EOF

systemctl --user daemon-reload
systemctl --user enable --now vidaviva-backup.timer
echo "Backup automático instalado. Próximo horário:"
systemctl --user list-timers vidaviva-backup.timer --no-pager
