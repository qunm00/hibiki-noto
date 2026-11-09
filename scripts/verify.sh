#!/usr/bin/env bash
#
# Verifies a hibiki-noto checkout: types, lint, tests, and a production build.
#
# The default run covers the fast gates and needs no display. Pass --package to
# add the `tauri build` bundle step, which needs the bundling tools of the host
# OS.
#
# Usage: bash scripts/verify.sh [--package]
# Exit:  0 when every step passed, 1 when a step failed, 2 on a bad argument or
#        a tool that is not on PATH.

set -uo pipefail

script_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
app_dir=$(dirname "$script_dir")
manifest="$app_dir/src-tauri/Cargo.toml"

package=0
for argument in "$@"; do
  case "$argument" in
    --package) package=1 ;;
    -h | --help)
      sed -n '2,12p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *)
      printf 'verify: unknown argument: %s\n' "$argument" >&2
      exit 2
      ;;
  esac
done

# `set -e` is off on purpose: one broken gate must not hide the others, so each
# step records its own result and the summary decides the exit code.
results=()
failures=0
started=$SECONDS

run_step() {
  local name="$1"
  shift

  printf '\n== %s ==\n' "$name"
  if "$@"; then
    results+=("PASS  $name")
  else
    local status=$?
    results+=("FAIL  $name (exit $status)")
    failures=$((failures + 1))
  fi
}

require_tool() {
  if ! command -v "$1" >/dev/null 2>&1; then
    printf 'verify: %s is not on PATH\n' "$1" >&2
    exit 2
  fi
}

require_tool node
require_tool pnpm
require_tool cargo

if [[ ! -f "$manifest" ]]; then
  printf 'verify: no cargo manifest at %s\n' "$manifest" >&2
  exit 2
fi

printf 'verify: %s\n' "$app_dir"
printf 'verify: node %s, pnpm %s\n' "$(node --version)" "$(pnpm --version)"
printf 'verify: %s\n' "$(cargo --version)"

run_step "frontend type check" pnpm --dir "$app_dir" check
run_step "frontend lint" pnpm --dir "$app_dir" lint
run_step "frontend tests" pnpm --dir "$app_dir" test
run_step "frontend build" pnpm --dir "$app_dir" build
run_step "rust format" cargo fmt --manifest-path "$manifest" --all --check
run_step "rust lint" cargo clippy --manifest-path "$manifest" --all-targets -- -D warnings
run_step "rust tests" cargo test --manifest-path "$manifest"

if [[ "$package" == "1" ]]; then
  # CI=true keeps the bundler from waiting on a prompt.
  run_step "package bundles" env CI=true pnpm --dir "$app_dir" tauri build
else
  results+=("SKIP  package bundles (pass --package to run tauri build)")
fi

printf '\n== summary ==\n'
for result in "${results[@]}"; do
  printf '%s\n' "$result"
done
printf 'elapsed: %ss\n' "$((SECONDS - started))"

if [[ "$failures" -gt 0 ]]; then
  printf 'verify: %s step(s) failed\n' "$failures" >&2
  exit 1
fi

printf 'verify: ok\n'
