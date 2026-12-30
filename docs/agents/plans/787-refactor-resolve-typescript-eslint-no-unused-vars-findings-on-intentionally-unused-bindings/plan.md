# Plan: Resolve no-unused-vars findings on intentionally unused bindings

Issue: [787-refactor-resolve-typescript-eslint-no-unused-vars-findings-on-intentionally-unused-bindings.md](../../issues/787-refactor-resolve-typescript-eslint-no-unused-vars-findings-on-intentionally-unused-bindings.md)

## Overview

Codacy's `argsIgnorePattern` is a UI setting that cannot be changed from the repository, so take
the issue's fallback: remove the unused bindings from the code, keeping behaviour and types intact.

## Agents involved

- [backend](backend.md)
- [frontend](frontend.md)

## Shared contracts

None. The two changes are independent and no API or interface signature changes.
