# The engine alone. It needs only a C++17 compiler and no library.
# The same file builds it natively and, through emcmake, for WebAssembly.

cmake_minimum_required(VERSION 3.16)
project(WebThomson CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
if(NOT CMAKE_BUILD_TYPE)
  set(CMAKE_BUILD_TYPE Release)
endif()

set(SRC ${CMAKE_CURRENT_SOURCE_DIR}/engine/src)
add_library(webthomson STATIC ${SRC}/surface.cpp ${SRC}/interaction.cpp ${SRC}/triangulation.cpp ${SRC}/cap.cpp ${SRC}/construct.cpp ${SRC}/methods.cpp ${SRC}/engine.cpp)
target_include_directories(webthomson PUBLIC ${SRC})
target_compile_options(webthomson PRIVATE -Wall -Wextra $<$<CONFIG:Release>:-O3>)
# Sums over pairs may be done in any order, so that the compiler can work on two pairs at a time.
set_source_files_properties(${SRC}/interaction.cpp PROPERTIES COMPILE_OPTIONS "-fassociative-math;-fno-signed-zeros;-fno-trapping-math;-freciprocal-math;-fno-math-errno")

if(EMSCRIPTEN)
  target_compile_options(webthomson PUBLIC -fwasm-exceptions -msimd128)
  target_link_options(webthomson PUBLIC -fwasm-exceptions -sALLOW_MEMORY_GROWTH=1 -sSTACK_SIZE=1MB)
endif()

enable_testing()
add_executable(engine_tests engine/tests/test_engine.cpp)
target_link_libraries(engine_tests webthomson)
add_test(NAME engine COMMAND engine_tests)

if(EMSCRIPTEN)
  target_link_options(engine_tests PRIVATE -sEXIT_RUNTIME=1)
  # The module for the web page: webthomson.mjs and webthomson.wasm
  add_executable(webthomson_module engine/bindings/bindings.cpp)
  set_target_properties(webthomson_module PROPERTIES OUTPUT_NAME webthomson SUFFIX .mjs)
  target_link_libraries(webthomson_module webthomson embind)
  target_link_options(webthomson_module PRIVATE
    -sMODULARIZE=1 -sEXPORT_ES6=1 -sEXPORT_NAME=createWebThomson -sENVIRONMENT=web,worker,node -sFILESYSTEM=0)
endif()
