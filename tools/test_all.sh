#!/bin/bash
# Builds the engine natively and as WebAssembly and runs all tests, several at a time.
#
#   tools/test_all.sh
#
# Needs CMake, a C++17 compiler, Node, and Emscripten (source emsdk_env.sh first). JOBS sets how many tests run at the
# same time (default 6).

set -euo pipefail
cd "$(dirname "$0")/.."
export JOBS="${JOBS:-6}"
export logs=$(mktemp -d "${TMPDIR:-/tmp}/webthomson.XXXXXX")
trap 'rm -rf "$logs"' EXIT

native() { cmake -S . -B build -DCMAKE_BUILD_TYPE=Release && cmake --build build --parallel "$JOBS"; }
native > "$logs/native" 2>&1 & one=$!
tools/build_web.sh > "$logs/web" 2>&1 & two=$!
wait $one || { cat "$logs/native"; exit 1; }
wait $two || { cat "$logs/web"; exit 1; }

part() {                                       # name, command and its arguments
  log="$logs/$(echo "$1" | tr -c 'a-zA-Z0-9\n' '_')"
  if "${@:2}" > "$log" 2>&1; then echo "ok      $1"; else echo "FAILED  $1"; grep -i 'fail\|error' "$log" | head; exit 1; fi
}
export -f part
failed=0
{
  for group in surfaces interactions triangulations constructions minima searches thermal local editing caps; do
    printf 'native: %s\0./build/engine_tests\0%s\0' "$group" "$group"
    printf 'WebAssembly: %s\0node\0build-wasm/engine_tests.js %s\0' "$group" "$group"
  done
  for words in "table" "small" "icosahedral" "hopping 1" "hopping 2" "hopping 3" "genetic" "from 12" "jammed" "add up" "crowding" "melts"; do printf 'physics: %s\0node\0tests/physics.mjs %s\0' "$words" "$words"; done
  for words in "examples" "every method" "by hand" "during a run" "scars" "refused" "saved" "surface geometry" "all its files"; do printf 'page: %s\0node\0tests/page.mjs %s\0' "$words" "$words"; done
} | xargs -0 -n 3 -P "$JOBS" bash -c 'case "$1" in
  node) file="${2%% *}"; part "$0" node "$file" "${2#* }" ;;
  *) part "$0" "$1" "$2" ;;
esac' || failed=1
[ $failed = 0 ] && echo "all tests passed" || { echo "some tests FAILED"; exit 1; }
