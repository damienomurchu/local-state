# Repository instructions

## Sources of truth

- `docs/product-spec.md` defines product behaviour and version-one scope.
- `docs/architecture.md` describes the intended technical design.
- Accepted records in `docs/decisions/` govern consequential technical choices and override conflicting architecture text. ADR 0000 sets the default constraints for all subsequent decisions.
- Material in `docs/reference/` is contextual and visual guidance, not an authoritative or pixel-perfect specification.

Do not duplicate requirements into this file. If implemented behaviour changes, update the relevant requirement and acceptance criteria deliberately.

## Product invariants

- Local State must remain usable without a network connection.
- Version one is personal, single-user, Mac-only, and local-first.
- Implement with browser-native HTML, CSS, and JavaScript modules without a build step. Do not add accounts, cloud synchronization, a backend, telemetry, Electron, Tauri, or network-dependent runtime features.
- Keep all production assets local. Add a service worker only if verified as necessary for reliable installed offline use, and keep its scope minimal.
- User data must persist across refreshes, application closure, sleep, and machine restarts.
- Persist one versioned application-state document atomically in IndexedDB. Version one supports one active application instance.
- Keyboard interaction is a first-class requirement; mouse interaction must remain available.
- Task buckets are manually curated. Do not move tasks based on calendar dates.
- Persisted-schema changes require a schema-version increment, a migration, and compatibility tests.
- Exported backups must be versioned and restorable.

## Security and dependencies

- Keep zero third-party runtime dependencies by default. Any exception requires a separate accepted architecture decision.
- Keep development dependencies few, pinned by the committed lockfile, and justified by a material correctness or verification benefit.
- Prefer adequate browser capabilities over convenience packages.
- Render user-entered and imported content as plain text. Do not interpret it as HTML or Markdown, and do not use it with `innerHTML`.
- Treat backup files as untrusted input. Bound file size, record counts, and text lengths; validate every value before mutating persisted state.
- Permit only explicitly approved external-link schemes. Do not fetch remote previews, metadata, fonts, scripts, styles, icons, or images.
- Maintain a restrictive production Content Security Policy that prohibits unneeded network connections and executable inline content.
- Do not dynamically execute imported data or construct code from user-controlled strings.

## Development expectations

- Keep domain logic independent of UI components and browser persistence where practical.
- Derive tests from requirement IDs in `docs/product-spec.md`.
- Add or update validation commands in `README.md` once the toolchain exists.
- Record only consequential, costly-to-reverse technical choices as architecture decision records.
- Resolve documentation conflicts explicitly; do not implement around an accepted ADR silently.
- Do not silently expand deferred version-two features into version one.
