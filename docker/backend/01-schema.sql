-- GeoLeaf — dev proof backend
--
-- Stands up the backend the offline proof criterion requires: pull a bounded set of
-- entities, edit them offline, push them back, and reconcile identity. Without it the
-- host resolved to 127.0.0.1 with no Traefik router behind it, and the only
-- authenticated E2E mocked every response.
--
-- DEV ONLY. Runs against the bench's own PostGIS: service `db` of docker-compose.dev.yml,
-- service `postgis` of docker-compose.ci.yml. Never deployed.
--
-- Two consumers, one table:
--   * pygeoapi  -> OGC API Features, the READ side. `ogc-api-loader.ts`
--     already speaks it: `next` link pagination, `bbox`, `limit`, `AbortSignal`.
--     ⚠️ pg_featureserv was tried first and REJECTED on a measurement -- it emits no
--     `next` link, so the pull would stop after page one and report success. See
--     docker/backend/README.md.
--   * PostgREST -> the WRITE side, `collection` dialect: the adapters
--     POST a flat `{ ...properties, geom }` body to `{baseUrl}/{layerId}`, which is
--     exactly PostgREST's table endpoint.

BEGIN;

CREATE EXTENSION IF NOT EXISTS postgis;

CREATE SCHEMA IF NOT EXISTS api;

-- ── Roles ────────────────────────────────────────────────────────────────────
--
-- `geoleaf_auth` is the role PostgREST connects as. It is NOINHERIT on purpose: it
-- holds no privilege of its own and can only reach what a JWT's `role` claim lets it
-- SET ROLE into. A token that carries no role therefore gets `geoleaf_anon`, never
-- write access -- which is the SQL-side mirror of contract invariant S6: pull never
-- grants write.

DO $$ BEGIN
    CREATE ROLE geoleaf_anon NOLOGIN;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE ROLE geoleaf_editor NOLOGIN;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    EXECUTE format(
        'CREATE ROLE geoleaf_auth NOINHERIT LOGIN PASSWORD %L',
        current_setting('geoleaf.auth_password')
    );
EXCEPTION WHEN duplicate_object THEN
    EXECUTE format(
        'ALTER ROLE geoleaf_auth PASSWORD %L',
        current_setting('geoleaf.auth_password')
    );
END $$;

GRANT geoleaf_anon, geoleaf_editor TO geoleaf_auth;

-- ── The layer table ──────────────────────────────────────────────────────────
--
-- Mirrors `profiles/monde/layers/carnet/carnet_config.json` -- the editable point layer of
-- the profile the end-to-end suite runs on, and the one layer that declares a pull source AND
-- a write block. Column names are the layer's attribute names, because the `collection`
-- dialect sends properties FLAT under their own names (`buildCollectionBody`,
-- collection-rest-adapter.ts).
--
-- ⚠️ `"categoryId"` and `"subCategoryId"` are QUOTED on purpose: those two are the names the
-- profile's taxonomy reads. An unquoted column would fold to lower case and PostgREST
-- would refuse the body.
--
-- Three columns exist for the contract rather than for the business model:
--
--   * `local_id`   -- the client-minted `LocalId`. UNIQUE, so a replayed push collides
--                     instead of duplicating: this is what makes replay idempotent (4.5).
--                     Contract point 2: the queue references localId and never serverId.
--   * `id`         -- the `ServerId`, assigned here and returned to the client, which is
--                     the reconciliation 4.5 performs.
--   * `updated_at` -- the `VersionMarker` of kind `timestamp`. Read at pull, sent back at
--                     push so a conflict becomes DETECTABLE (4.6). Without it
--                     `lastWriteWins` could not be a declared policy, only an accident.
--
-- A fourth, `deleted_at`, is the delta's: see "Declared freshness and deletions" below.

CREATE TABLE IF NOT EXISTS api.carnet (
    id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    local_id           text UNIQUE,
    titre              text NOT NULL,
    "categoryId"       text,
    "subCategoryId"    text,
    statut             text,
    note               numeric,
    description        text,
    description_longue text,
    services           jsonb,
    mots_cles          jsonb,
    horaires           jsonb,
    site_web           text,
    vue_satellite      text,
    galerie            jsonb,
    photo              text,
    photos             jsonb,
    geom               geometry(Point, 4326) NOT NULL,
    updated_at         timestamptz NOT NULL DEFAULT now(),
    deleted_at         timestamptz
);

CREATE INDEX IF NOT EXISTS carnet_geom_idx ON api.carnet USING GIST (geom);
CREATE INDEX IF NOT EXISTS carnet_updated_at_idx ON api.carnet (updated_at);
CREATE INDEX IF NOT EXISTS carnet_deleted_at_idx ON api.carnet (deleted_at);

-- The version marker must move on every UPDATE, and it must NOT be writable by the
-- client: a freshness marker the writer controls detects nothing.
CREATE OR REPLACE FUNCTION api.touch_updated_at() RETURNS trigger AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS carnet_touch ON api.carnet;
CREATE TRIGGER carnet_touch
    BEFORE INSERT OR UPDATE ON api.carnet
    FOR EACH ROW EXECUTE FUNCTION api.touch_updated_at();

-- ── Privileges ───────────────────────────────────────────────────────────────

GRANT USAGE ON SCHEMA api TO geoleaf_anon, geoleaf_editor;

GRANT SELECT ON api.carnet TO geoleaf_anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON api.carnet TO geoleaf_editor;

-- `GENERATED ALWAYS AS IDENTITY` needs no sequence grant, and deliberately so: the
-- client cannot choose a server id, which is the whole point of reconciliation.

COMMIT;

-- ── Read-side connection role ────────────────────────
--
-- 🛑 pg_featureserv does NOT `SET ROLE` per request the way PostgREST does: it queries
-- as its connection role directly. Pointing it at `geoleaf_auth` therefore showed
-- `"collections": []` -- not a configuration miss, a consequence of that role being
-- NOINHERIT. NOINHERIT is right for PostgREST (it is what makes an unauthenticated
-- request land on `geoleaf_anon` and nowhere else), so the fix is a second role rather
-- than weakening the first.
--
-- `geoleaf_ogc` is read-only AT THE DATABASE, not by convention: even a bug in the
-- read path cannot write. That is contract invariant S6 held twice over -- pull grants
-- no write access, and the puller has none to grant.

DO $$ BEGIN
    EXECUTE format(
        'CREATE ROLE geoleaf_ogc LOGIN PASSWORD %L',
        current_setting('geoleaf.auth_password')
    );
EXCEPTION WHEN duplicate_object THEN
    EXECUTE format(
        'ALTER ROLE geoleaf_ogc PASSWORD %L',
        current_setting('geoleaf.auth_password')
    );
END $$;

GRANT USAGE ON SCHEMA api TO geoleaf_ogc;
GRANT SELECT ON api.carnet TO geoleaf_ogc;

-- ── Declared freshness and deletions: the delta (SERVER_CONTRACT.md §1.3) ────
--
-- A layer declaring `offline.source.delta` asks for WHAT CHANGED SINCE AN INSTANT,
-- DELETIONS INCLUDED. Two things the bench lacked make that answerable, and neither is
-- guessable from the pull side:
--
--   * a deletion has to SURVIVE as a row -- a hard DELETE leaves nothing to serve, so a
--     device that was offline when it happened never learns of it;
--   * the collection serving deltas has to CARRY those rows while the collection serving
--     complete pulls must NOT: a client that declares no `deletedProperty` never
--     consults one, so a tombstone reaching it would be stored as a LIVE entity.
--
-- Hence one table and two faces, rather than one collection doing both jobs.
--
-- ⚠️ `deleted_at` is not a business column. It is the contract's `deletedProperty`, and
-- the marker carries the instant of the deletion because the soft delete is an UPDATE,
-- which fires `touch_updated_at`. Guarantee 2 of §1.3, held by construction. The column and
-- its index are created with the table, above.

-- The face that serves COMPLETE pulls: live rows only, so the existing collection keeps
-- its meaning exactly. Repointed in pygeoapi.config.yml.
DROP VIEW IF EXISTS api.carnet_live;
CREATE VIEW api.carnet_live AS
    SELECT * FROM api.carnet WHERE deleted_at IS NULL;

-- The face that serves DELTAS: every row, tombstones included. It is WRITABLE, and the
-- layer declaring the delta both reads and writes it -- `{baseUrl}/{layerId}` makes the
-- write endpoint follow the layer id, so the two faces never cross.
--
-- 🛑 The `INSTEAD OF DELETE` returns OLD, and that return is the whole point. MEASURED,
-- both ways, on 20/09/2026:
--
--   * a `BEFORE DELETE` trigger on the TABLE returning NULL soft-deletes correctly, but
--     PostgREST's `RETURNING` is then empty and the filtered DELETE answers `200 []` --
--     which SERVER_CONTRACT.md §2.2 reads as a CONFLICT, not a success. The queue then
--     re-reads the row, keeps the tombstone locally as a live entity, and resends
--     unfiltered. The delete does land, after a detour that looks like a data race.
--   * an `INSTEAD OF DELETE` on a VIEW returning OLD answers `200 [row]` -- §2.2's
--     success, with no detour.
--
-- ⚠️ The contract does not say this anywhere, and the difference is invisible to any
-- fake: it takes one real server wired both ways to see it. A soft-delete server that
-- returns nothing is not refused by the contract, it is silently mis-read by it.
DROP VIEW IF EXISTS api.carnet_delta CASCADE;
CREATE VIEW api.carnet_delta AS
    SELECT * FROM api.carnet;

CREATE OR REPLACE FUNCTION api.carnet_delta_delete() RETURNS trigger AS $$
BEGIN
    UPDATE api.carnet SET deleted_at = now() WHERE id = OLD.id;
    RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER carnet_delta_del INSTEAD OF DELETE ON api.carnet_delta
    FOR EACH ROW EXECUTE FUNCTION api.carnet_delta_delete();

GRANT SELECT ON api.carnet_live TO geoleaf_ogc, geoleaf_anon, geoleaf_editor;
GRANT SELECT ON api.carnet_delta TO geoleaf_ogc, geoleaf_anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON api.carnet_delta TO geoleaf_editor;
