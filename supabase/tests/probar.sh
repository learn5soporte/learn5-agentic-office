#!/usr/bin/env bash
# Aplica la migración a un Postgres temporal y comprueba sus reglas de acceso.
# No se conecta a ninguna base existente. Requiere Postgres 15 o superior.
set -euo pipefail

raiz="$(cd "$(dirname "$0")/.." && pwd)"
bin="${PG_BIN:-$(pg_config --bindir)}"
dir="$(mktemp -d)"
trap '"$bin/pg_ctl" -D "$dir/datos" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT

"$bin/initdb" -D "$dir/datos" -U postgres -A trust >/dev/null
"$bin/pg_ctl" -D "$dir/datos" -o "-c listen_addresses='' -k $dir" -l "$dir/log" -w start >/dev/null

sql() { "$bin/psql" -X -q -v ON_ERROR_STOP=1 -h "$dir" -U postgres "$@"; }
sql -f "$raiz/tests/entorno_supabase.sql"
sql -f "$raiz/migrations/0001_core_comercial.sql"
sql -f "$raiz/tests/core_comercial.sql"

# Dos reservas simultáneas de 6 USD con un tope de 10: solo cabe una.
reserva="set role authenticated; set app.uid = '00000000-0000-0000-0000-0000000000a1';
  begin; insert into core.ejecuciones (agente, modelo, costo_usd) values ('paralelo', 'm', 6);
  select pg_sleep(1); commit;"
sql -c "$reserva" >/dev/null 2>&1 & uno=$!
sql -c "$reserva" >/dev/null 2>&1 & dos=$!
wait "$uno" || true
wait "$dos" || true
filas="$(sql -At -c "select count(*) from core.ejecuciones where agente = 'paralelo'")"
[ "$filas" = 1 ] || { echo "FALLO: $filas reservas simultáneas aceptadas, se esperaba 1"; exit 1; }

echo "Business Core: todas las comprobaciones pasan."
