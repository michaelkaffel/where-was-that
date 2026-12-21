#!/usr/bin/env bash
# Resets the shared preview database when it has drifted from main
# (DESIGN.md, Environments: Previews). Run by the Preview cleanup workflow
# from apps/web, with main checked out, after a PR is merged or closed.
#
# Drift means the database records a migration that main doesn't have: one
# from a PR closed without merging. Then every table is dropped and main's
# migrations are applied, leaving the tables empty. Otherwise nothing
# changes, so a preview account and its data last from one PR to the next.
#
# Usage: scripts/reset-preview-db-on-drift.sh <database-id> [cf flags...]
# Extra flags (such as --profile) go to every cf call. `cf d1 query` has no
# local mode, so the script only runs against a database on Cloudflare.
set -euo pipefail

db="${1:?usage: $0 <database-id> [cf flags...]}"
shift
migrations_dir=../api/migrations

# One SQL batch; cf prints a JSON array with one result per statement. Any
# other answer (an error object, a failed statement) stops the script, so a
# failed query is never read as an empty result.
query() {
    local out
    out=$(pnpm exec cf d1 query "$db" "$@" --sql "$sql")
    if ! jq -e 'type == "array" and all(.[]; .success == true)' >/dev/null <<<"$out"; then
        echo "::error::A query on the preview database failed: $out" >&2
        exit 1
    fi
    printf '%s\n' "$out"
}

# Names of a kind of schema object, without SQLite's and Cloudflare's own.
# Always assigned to a variable before use (`x=$(names ...)`): only then does
# a failed query stop the script, which a test or `< <(...)` would ignore.
names() {
    sql="select name from sqlite_master where $1 and name not like 'sqlite_%' and name not like '_cf_%' order by name"
    query "${@:2}" | jq -r '.[0].results[].name'
}

# Stops the script unless every name is one this app's migrations could
# create, since the names go into SQL. Called directly, never in `$(...)`.
check_names() {
    for name in "$@"; do
        if [[ ! "$name" =~ ^[A-Za-z0-9_]+$ ]]; then
            echo "::error::Unexpected name in the preview database: $name" >&2
            exit 1
        fi
    done
}

bookkeeping=$(names "type = 'table' and name = 'd1_migrations'" "$@")
if [ -z "$bookkeeping" ]; then
    echo 'The preview database has no migrations yet: nothing to check.'
    exit 0
fi

sql='select name from d1_migrations order by id'
result=$(query "$@")
applied=$(jq -r '.[0].results[].name' <<<"$result")

drifted=()
while IFS= read -r name; do
    [ -n "$name" ] || continue
    if [ ! -f "$migrations_dir/$name" ]; then
        drifted+=("$name")
    fi
done <<<"$applied"

if [ "${#drifted[@]}" -eq 0 ]; then
    echo "No drift: every migration in the preview database is on main. Its data stays."
    exit 0
fi

echo "Drift: the preview database has migrations main doesn't: ${drifted[*]}"
echo 'Dropping every table and applying main’s migrations.'

# Views and virtual tables first: dropping a virtual table (FTS5) drops its
# own shadow tables, which can't be dropped on their own.
views=$(names "type = 'view'" "$@")
virtual=$(names "type = 'table' and sql like 'CREATE VIRTUAL TABLE%'" "$@")
check_names $views $virtual
first=()
for name in $views; do
    first+=("drop view if exists \"$name\"")
done
for name in $virtual; do
    first+=("drop table if exists \"$name\"")
done
if [ "${#first[@]}" -gt 0 ]; then
    sql=$(printf '%s; ' "${first[@]}")
    query "$@" >/dev/null
fi

# Then the rest, in one batch, with foreign keys checked only at its end,
# when every table referring to another is gone too.
tables=$(names "type = 'table'" "$@")
check_names $tables
drops=('pragma defer_foreign_keys = on')
for name in $tables; do
    drops+=("drop table \"$name\"")
done
sql=$(printf '%s; ' "${drops[@]}")
query "$@" >/dev/null

pnpm exec cf d1 migrations apply "$db" --dir "$migrations_dir" "$@"
echo 'The preview database is reset: main’s tables, no data.'
