# Plan: Fix failing Standalone tests

Issue: [781-fix-failing-standalone-tests.md](../../issues/781-fix-failing-standalone-tests.md)

## Overview
Make the phpMyAdmin "older image" test derive its version from `FIRST_PHPMYADMIN_VERSION` instead of the client's current version, so a version bump no longer breaks it. Only standalone tests change.

See [standalone.md](standalone.md) for the full plan.
