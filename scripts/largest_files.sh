#!/bin/bash
# Lists the 10 largest files committed in HEAD (sizes in MB).
set -eo pipefail
cd "$(dirname "$0")/.."

git -c core.quotePath=false ls-tree -r -l HEAD |
  sort -k4,4nr |
  awk -F'\t' 'NR <= 10 { split($1, meta, " "); printf "%8.2f MB  %s\n", meta[4] / 1048576, $2 }'
