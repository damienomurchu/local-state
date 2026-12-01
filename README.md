# Local State

**Your Working Memory**

Local State is a private, offline working-memory dashboard for one person on one Mac. It brings manually curated tasks, priorities, asks and follow-ups, project context, a scratch pad, and a focus timer into one calm, keyboard-friendly overview.

The dependency-free baseline application is implemented. It stores its complete state locally in IndexedDB and can be installed for offline use by a supporting browser.

## Product constraints

- Personal and single-user
- macOS desktop only for version one
- Fully functional offline
- Browser-managed local persistence
- No account, backend, cloud sync, telemetry, or collaboration
- Browser-native implementation with zero third-party runtime dependencies by default
- One dense overview rather than separate application pages

## Run locally

Local State requires no package installation or build step.

```sh
npm start
```

Open `http://127.0.0.1:4173/`. Run the zero-dependency checks with:

```sh
npm test
npm run check
```

## Documentation

- [Product specification](docs/product-spec.md) — authoritative version-one behaviour, scope, and acceptance criteria
- [Architecture](docs/architecture.md) — technical boundaries and implementation direction
- [Architecture decisions](docs/decisions/) — consequential accepted technical choices
- [Reference material](docs/reference/) — the original goals and conceptual dashboard mockup

When documents disagree, the product specification is authoritative about behaviour. Accepted architecture decision records are authoritative about their technical decisions.
