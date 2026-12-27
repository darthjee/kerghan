# bats suite for scripts/ (Render deploy, release). bats/bats is Alpine; the scripts need jq, and
# the release and version bump suites need git.
FROM bats/bats:1.11.0@sha256:e8f18e0acd4ea933bf019130b85033be75e8ce081db299e93578de83d7874e33

RUN apk add --no-cache git jq
