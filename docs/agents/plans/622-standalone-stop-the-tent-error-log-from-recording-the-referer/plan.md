# Plan: Standalone: stop the Tent error log from recording the Referer

Issue: [622-standalone-stop-the-tent-error-log-from-recording-the-referer.md](../../issues/622-standalone-stop-the-tent-error-log-from-recording-the-referer.md)

## Overview

Tent 1.5.0 (already pinned by #633) ships an Apache `ErrorLogFormat` without the `Referer`. This plan proves that fix for the standalone stack with a new error-log probe in `standalone/scripts/smoke_test.sh`, and retires every "until #622" note in the smoke script and the standalone docs. Kerghan adds no Apache configuration and no Tent variable.

See [standalone.md](standalone.md) for the full plan.
