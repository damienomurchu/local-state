# Local State

**Your Working Memory**

Local State is a private, offline operational dashboard for one person on one Mac. The next design connects ordered tasks, projects, commitments, and task-bound focus sessions, with a scratchpad and a durable activity journal.

The runnable app is still the earlier baseline. It has manually assigned task buckets, a separate Priorities card and Timer, and a 2×2 dashboard. It uses IndexedDB and can be installed for offline use in a supporting browser. The target design below has not yet been implemented.

## Product constraints

- Personal and single-user
- macOS desktop only for version one
- Fully functional offline
- Browser-managed local persistence
- No account, backend, cloud sync, telemetry, or collaboration
- Browser-native implementation with zero third-party runtime dependencies by default
- One everyday dashboard with project workspaces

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

- [Product specification](docs/product-spec.md) — target behaviour and scope
- [Implementation specification](docs/implementation-spec.md) — design, workflows, and acceptance scenarios
- [Architecture](docs/architecture.md) — technical boundaries and implementation direction
- [Architecture decisions](docs/decisions/) — consequential accepted technical choices
- [Reference material](docs/reference/) — the original goals and conceptual dashboard mockup

The product and implementation specifications describe the target release. Accepted architecture decisions govern technical constraints.
