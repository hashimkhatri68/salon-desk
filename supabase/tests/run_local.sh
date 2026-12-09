#!/usr/bin/env bash
# Runs the SQL tests against a throwaway database on a local Postgres 15+.
# Usage: PSQL="psql -U postgres" ./supabase/tests/run_local.sh
set -euo pipefail
cd "$(dirname "$0")"
PSQL=${PSQL:-psql}
DB=salon_test_$$
$PSQL -q -c "create database $DB" >/dev/null
trap '$PSQL -q -c "drop database $DB" >/dev/null' EXIT
$PSQL -q -v ON_ERROR_STOP=1 -d $DB -f local_auth_stub.sql
for f in ../migrations/*.sql; do $PSQL -q -v ON_ERROR_STOP=1 -d $DB -f "$f"; done
$PSQL -q -v ON_ERROR_STOP=1 -d $DB -f ledger_test.sql
