# 0001 — Use a client-only offline architecture

Status: Accepted  
Date: 2026-11-30

## Context

Local State is a personal tool for one person on one Mac. It must work completely offline, does not need synchronization or collaboration, and should avoid operational infrastructure. All current functionality can be implemented locally.

## Decision

Version one will be a client-only application delivered as static assets. It will have no backend, account system, cloud database, telemetry, or runtime network dependency.

All essential application assets will be available locally or through an offline application cache. User-initiated file exchanges stay offline. They include backup export and restore and, for the operational dashboard release, raw activity journal export.

## Consequences

- Local State remains fast, private, and usable without connectivity.
- There is no server to deploy, secure, monitor, or migrate.
- Cross-device use and remote recovery are unavailable in version one.
- Browser storage durability and manual backup/restore require careful treatment.
- Any future synchronization feature will require a new architectural decision rather than being added implicitly.
