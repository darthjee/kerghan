# Plan: Standalone: prove and document the query-string-free Tent access log

Issue: [606-standalone-drop-query-strings-and-referer-from-the-tent-access-log.md](../../issues/606-standalone-drop-query-strings-and-referer-from-the-tent-access-log.md)

## Overview
Tent 1.4.0 (already pinned, #620) drops the query string, the `Referer` and the Basic password from the Apache access log by default. This plan proves that in the standalone smoke test (`tent.log`, `kerghan.log`, `docker compose logs tent`) and documents the access-log shape, the known error-log gap (#622), the accepted residuals and the old lines left from before the upgrade. Kerghan adds no Apache configuration and no `TENT_ACCESS_LOG_FORMAT` pass-through.

See [standalone.md](standalone.md) for the full plan.
