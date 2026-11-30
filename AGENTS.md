# Repository instructions

## Sources of truth

- `docs/product-spec.md` defines product behaviour and version-one scope.
- `docs/architecture.md` describes the intended technical design.
- Accepted records in `docs/decisions/` document technical decisions that should not be reversed accidentally.
- Images in `docs/reference/` are conceptual references, not pixel-perfect requirements.

Do not duplicate requirements into this file. If implemented behaviour changes, update the relevant requirement and acceptance criteria deliberately.

## Product invariants

- Daybook must remain usable without a network connection.
- Version one is personal, single-user, Mac-only, and local-first.
- Do not add accounts, cloud synchronization, a backend, telemetry, or network-dependent runtime features.
- User data must persist across refreshes, application closure, sleep, and machine restarts.
- Keyboard interaction is a first-class requirement; mouse interaction must remain available.
- Task buckets are manually curated. Do not move tasks based on calendar dates.
- Persisted-schema changes require a schema-version increment, a migration, and compatibility tests.
- Exported backups must be versioned and restorable.

## Development expectations

- Keep domain logic independent of UI components and browser persistence where practical.
- Derive tests from requirement IDs in `docs/product-spec.md`.
- Add or update validation commands in `README.md` once the toolchain exists.
- Record only consequential, costly-to-reverse technical choices as architecture decision records.
- Do not silently expand deferred version-two features into version one.

