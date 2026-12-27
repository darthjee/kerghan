#!/usr/bin/env bash
#
# The GitHub release of scripts/release.sh. Meant to be SOURCED: it reads
# VERSION (args.sh) and uses fail (preflight.sh).

# Succeeds when the tag VERSION already has a GitHub release.
release_exists() {
  gh release view "$VERSION" --json tagName >/dev/null 2>&1
}

# Creates the GitHub release of the tag, leaving an existing one as it is.
# Never marked latest: bin/release_kerghan_assets.sh does that once the assets
# the installer downloads are uploaded.
create_github_release() {
  if release_exists; then
    echo "The GitHub release $VERSION already exists."
  elif gh release create "$VERSION" --verify-tag --title "$VERSION" \
    --generate-notes --latest=false; then
    echo "Created the GitHub release $VERSION."
  elif release_exists; then
    # Created meanwhile, by the release-kerghan-assets job.
    echo "The GitHub release $VERSION already exists."
  else
    fail "Could not create the GitHub release $VERSION."
  fi

  echo "Released $VERSION. Watch CircleCI for the deploy and publish jobs."
}
