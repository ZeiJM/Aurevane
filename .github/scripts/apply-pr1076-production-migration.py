"""Verify or apply PR #1076's reviewed production migrations together."""

import hashlib
import os
from pathlib import Path
import re
from runpy import run_path
import tempfile
from urllib.parse import unquote, urlsplit


BASE_SOURCE = "f53523b44c95755607ac389be25123a4a3eb5357"
BASE_COUNT = 305
BASE_VERSION = "20261204170000"
BASE_DIGEST = "ef824823c2bfb4d2cc1ad1a0824867f50da008a56c5edb232037bcafc05914df"
VERSION = "20261207141253"
NAME = "world_movement_authority_read"
SOURCE_DIGEST = "6878913d9ab6d091d5f98a3c084eafde2d7a9079bbec2e4205d803029011ee53"
FERRY_VERSION = "20261208051424"
FERRY_NAME = "world_isola_outer_island_ferries"
FERRY_DIGEST = "39620cb9244a3989ef2ba446a8a77835e9a0481e6b74af4e39cc2320a1a2440b"
REVIEWED = [(VERSION, NAME, SOURCE_DIGEST), (FERRY_VERSION, FERRY_NAME, FERRY_DIGEST)]
BASE_FERRY_DIGEST = "27a404d003991d2e1a3002d4767c298c40760252b3f8b7b5ddde60bdddf3628d"
FULL_FERRY_DIGEST = "698bdbb48662ac6fe137df9379d4f83340efc87942fe202437f971f366938949"
LEGACY = "public.read_world_state_before_ferry_v1(uuid,uuid,jsonb)"
PRIVATE = "app_private.read_owned_world_state_v2(uuid,uuid,jsonb,boolean)"
PUBLIC = "public.read_world_movement_authority_v1(uuid,uuid,jsonb)"


def migration_path(version, name):
    return Path(f"supabase/migrations/{version}_{name}.sql")


def read_source(version, name, digest):
    path = migration_path(version, name)
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != digest:
        raise SystemExit(f"The migration differs from the reviewed file: {path.name}.")
    source = raw.decode()
    if not source.startswith("begin;\n") or not source.endswith("\ncommit;\n"):
        raise SystemExit("Unexpected transaction boundaries in the reviewed file.")
    return source


def contract_sql(installed):
    phase = f"version in ('{VERSION}', '{FERRY_VERSION}')"
    history = f"""
      count(*) = {BASE_COUNT + len(REVIEWED) * int(installed)}
      and max(version) filter (where not ({phase})) = '{BASE_VERSION}'
      and encode(sha256(convert_to(string_agg(jsonb_build_array(version,name,statements)::text,
        E'\\n' order by version) filter (where not ({phase})), 'UTF8')), 'hex') = '{BASE_DIGEST}'
    """
    if installed:
        for version, name, digest in REVIEWED:
            history += f"""
              and count(*) filter (where version = '{version}' and name = '{name}'
                and cardinality(statements) = 1
                and encode(sha256(convert_to(statements[1], 'UTF8')), 'hex') = '{digest}') = 1
            """
        routines = f"""
          to_regprocedure('{PRIVATE}') is not null
          and to_regprocedure('{PUBLIC}') is not null
          and position('p_initial_state, true' in pg_get_functiondef(to_regprocedure('{LEGACY}'))) > 0
          and position('p_initial_state, false' in pg_get_functiondef(to_regprocedure('{PUBLIC}'))) > 0
          and has_function_privilege('service_role', to_regprocedure('{PUBLIC}'), 'EXECUTE')
          and not exists (
            select 1 from unnest(array['anon','authenticated','service_role']) role_name
            where has_function_privilege(role_name, to_regprocedure('{PRIVATE}'), 'EXECUTE')
          )
          and not has_function_privilege('anon', to_regprocedure('{PUBLIC}'), 'EXECUTE')
          and not has_function_privilege('authenticated', to_regprocedure('{PUBLIC}'), 'EXECUTE')
        """
    else:
        history += f"and count(*) filter (where {phase}) = 0"
        routines = f"""
          to_regprocedure('{PRIVATE}') is null
          and to_regprocedure('{PUBLIC}') is null
          and position('q.online desc,q.lvl desc,q.nm,q.cid' in
            pg_get_functiondef(to_regprocedure('{LEGACY}'))) > 0
        """
    ferry_table = "app_private.world_isola_ferry_services"
    ferry_digest = FULL_FERRY_DIGEST if installed else BASE_FERRY_DIGEST
    ferry_count = 13 if installed else 9
    return f"""
      (select {history} from supabase_migrations.schema_migrations)
      and (select proacl::text = '{{postgres=X/postgres}}'
        from pg_proc where oid = to_regprocedure('{LEGACY}'))
      and to_regprocedure('app_private.settle_world_ferry_v1(uuid,uuid)') is not null
      and to_regprocedure('app_private.settle_world_void_return_v1(uuid,uuid)') is not null
      and (select relrowsecurity from pg_class where oid = to_regclass('{ferry_table}'))
      and (select count(*) = {ferry_count}
        and encode(sha256(convert_to(string_agg(concat_ws('|', service_id, origin_sector,
          origin_x, origin_y, destination_sector, destination_x, destination_y, offset_ms),
          E'\\n' order by service_id collate "C"), 'UTF8')), 'hex') = '{ferry_digest}'
        from {ferry_table})
      and not exists (
        select 1 from unnest(array['anon','authenticated','service_role']) role_name
        where has_table_privilege(role_name, '{ferry_table}', 'SELECT,INSERT,UPDATE,DELETE')
      )
      and ({routines})
    """


def atomic_sql(sources):
    writes = []
    for (version, name, _), source in zip(REVIEWED, sources, strict=True):
        body = source.removeprefix("begin;\n").removesuffix("\ncommit;\n")
        writes.append(f"""
{body}
insert into supabase_migrations.schema_migrations(version,name,statements)
values ('{version}', '{name}', array[$reviewed_source${source}$reviewed_source$]);
""")
    changes = "\n".join(writes)
    return f"""
set local statement_timeout = '45s';
set local lock_timeout = '5s';
lock table supabase_migrations.schema_migrations in share row exclusive mode nowait;
lock table app_private.world_isola_ferry_services in share row exclusive mode nowait;
do $preflight$
begin
  if ({contract_sql(False)}) is not true then
    raise exception 'PR1076_PRODUCTION_BASELINE_CHANGED';
  end if;
end;
$preflight$;

{changes}

do $postflight$
begin
  if ({contract_sql(True)}) is not true then
    raise exception 'PR1076_PRODUCTION_POSTFLIGHT_FAILED';
  end if;
end;
$postflight$;
"""


def main():
    expected_source = os.environ["EXPECTED_SOURCE"]
    operation = os.environ["OPERATION"]
    staged_deployment = os.environ["STAGED_DEPLOYMENT"]
    if (not re.fullmatch(r"[0-9a-f]{40}", expected_source)
            or operation not in {"plan", "apply"}
            or (operation == "apply" and not re.fullmatch(r"dpl_[A-Za-z0-9]+", staged_deployment))):
        raise SystemExit("Supply the exact merged source and, for apply, its verified staged deployment ID.")

    helpers = run_path(str(Path(__file__).with_name("apply-aurevane-world-map-geometry.py")))
    run = helpers["run"]
    query = helpers["query"]
    if run(["git", "rev-parse", "HEAD"], "Source identity").strip() != expected_source:
        raise SystemExit("The checkout differs from the tested source.")
    inventory = [f"A\t{migration_path(version, name)}" for version, name, _ in REVIEWED]
    if run(["git", "diff", "--name-status", BASE_SOURCE, "HEAD", "--", "supabase/migrations"],
           "Candidate migration inventory").splitlines() != inventory:
        raise SystemExit("The candidate changes migrations outside the reviewed inventory.")
    run(["git", "diff", "--exit-code", "HEAD", "--", "."], "Clean tracked-source check")
    sources = [read_source(*migration) for migration in REVIEWED]
    connection = urlsplit(helpers["production_url"](os.environ.pop("AUREVANE_PRODUCTION_DB_URL", "")))

    state = query(connection, f"select jsonb_build_object('pending', ({contract_sql(False)}),"
                              f"'installed', ({contract_sql(True)}));")
    if state.get("installed") is True:
        print("Verified both installed migrations, the exact ferry registry and preserved grants.")
        return
    if state.get("pending") is not True:
        raise SystemExit("Production history or routines differ from the reviewed baseline.")
    if operation == "plan":
        print(f"Verified the production baseline for migrations {VERSION} and {FERRY_VERSION}.")
        return

    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "pr1076.sql"
        path.write_text(atomic_sql(sources))
        run(["psql", "-XqAtw", "-v", "ON_ERROR_STOP=1", "--single-transaction", "--file", str(path)],
            "Atomic PR #1076 production migration", timeout=75,
            env={**os.environ, "PGHOST": connection.hostname, "PGPORT": str(connection.port),
                 "PGDATABASE": "postgres", "PGUSER": connection.username,
                 "PGPASSWORD": unquote(connection.password), "PGCONNECT_TIMEOUT": "15",
                 "PGSSLMODE": connection.query.removeprefix("sslmode=")})
    if query(connection, f"select ({contract_sql(True)}) is true;") is not True:
        raise SystemExit("The installed migration or routine grants could not be verified.")
    print(f"Recorded and verified migrations {VERSION} and {FERRY_VERSION} "
          f"for {expected_source}, staged at {staged_deployment}.")


if __name__ == "__main__":
    main()
