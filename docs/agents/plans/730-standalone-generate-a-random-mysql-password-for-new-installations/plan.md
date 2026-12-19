# Plan: Standalone: generate a random MySQL password for new installations

Issue: [730-standalone-generate-a-random-mysql-password-for-new-installations.md](../../issues/730-standalone-generate-a-random-mysql-password-for-new-installations.md)

## Overview
The `kerghan` client writes a random `KERGHAN_MYSQL_PASSWORD` when it creates `kerghan.env`, and `kerghan reset` replaces a default password once the data volume is gone. Existing installations are never changed by `up`, `update` or `update-env`, and `configure` guards the key.

See [standalone.md](standalone.md) for the full plan.
