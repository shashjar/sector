# Local traffic coordination · 2026-12-23

Can two independently loaded handlers coordinate without a provider account? At baseline `762fc1f`, running `SECTOR_TEST_REDIS=1 npm test -- app/api/traffic` with Redis 7.2.5 and Node 22.23.3 passed 28 tests across three files, including all four opt-in cases.

[Integration evidence](../../app/api/traffic/redis.test.ts) covers one upstream fill with original observation time, shared Retry-After and backoff across areas through recovery, rejection of late writes after reservation expiry and global spacing after failure. The local adapter runs the actual Redis scripts over a private Unix socket. Provider traffic is synthetic. No paid requests.

The initial sandbox run could not create the sockets. Use a machine permitting private Unix sockets. A skipped suite is inconclusive. These tests do not measure hosted REST, CDN behavior, instance routing or production secrets. Retain the local checks and follow the [deployment guidance](../traffic-cache.md) for separate authorized verification.
