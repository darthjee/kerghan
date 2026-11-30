#!/usr/bin/env bash
set -euo pipefail
set -x

# navi/ has no CI job or test suite of its own (see docs/agents/contributing.md's CI Checks
# table). This is a YAML syntax sanity check only, not a substitute for one.
python_image=$(grep '^python=' images | sed -e 's/^python=//' || true)

if [ -z "$python_image" ]; then
  echo "The images file has no python= entry (or it is empty):" \
    "cannot select the python image." >&2
  exit 1
fi

docker run --rm -v "$PWD/navi":/navi:ro "$python_image" sh -c '
  pip install --quiet pyyaml==6.0.4
  for f in $(find /navi -name "*.yaml" -o -name "*.yml"); do
    python3 -c "import yaml, sys; yaml.safe_load(open(sys.argv[1]))" "$f" || exit 1
  done
'
