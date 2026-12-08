# Plan: Split integrations-github.contract.spec.ts (434 lines) and extract test support

Issue: [665-split-integrations-github-contract-spec-ts-434-lines-and-extract-test-support.md](../../issues/665-split-integrations-github-contract-spec-ts-434-lines-and-extract-test-support.md)

## Overview
Split the 434-line fake-fidelity contract spec along its three top-level `describe` blocks (repo fidelity, issue fidelity, the fake's self-tests), moving the shared constants, rows and real-vs-fake call helpers into a new `support/integrations-github-contract.ts`. Test-only change, owned by the backend agent.

See [backend.md](backend.md) for the full plan.
