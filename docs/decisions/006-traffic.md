# Coordinate traffic when a shared store is configured

In use at `762fc1f` · recorded 2026-12-23

Per-process caching cannot coordinate a deployment. Optional Redis scripts share reservations, snapshots and cooldowns. Keep process-only behavior when both settings are absent.

Partial configuration or a store failure must not create uncontrolled upstream traffic. Revisit with quota and deployment evidence.

See [app/api/traffic/shared.ts](../../app/api/traffic/shared.ts) and [docs/traffic-cache.md](../../docs/traffic-cache.md).
