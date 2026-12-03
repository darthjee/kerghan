# Plan: Pin the darthjee/kerghan base image by digest in the Render production Dockerfile

Issue: [638-pin-the-darthjee-kerghan-base-image-by-digest-in-the-render-production-dockerfile.md](../../issues/638-pin-the-darthjee-kerghan-base-image-by-digest-in-the-render-production-dockerfile.md)

## Overview
Deploy Render from `docker.io/darthjee/kerghan@sha256:<index digest>`, using the digest `release-kerghan` records, instead of having Render build a thin Dockerfile from the release tag.

See [infra.md](infra.md) for the full plan.
