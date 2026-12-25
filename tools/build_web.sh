#!/bin/sh
# Build the WebAssembly module and put it where the page looks for it. Needs Emscripten (emcmake) and CMake on the path.
set -e
cd "$(dirname "$0")/.."
emcmake cmake -S . -B build-wasm -DCMAKE_BUILD_TYPE=Release > /dev/null
cmake --build build-wasm -j 8
mkdir -p docs/engine
cp build-wasm/webthomson.mjs build-wasm/webthomson.wasm docs/engine/
ls -l docs/engine
