#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${ANDROID_NDK_ROOT:?Use nix develop}"
sysroot="$ANDROID_NDK_ROOT/toolchains/llvm/prebuilt/linux-x86_64/sysroot"
[[ -d "$sysroot" ]] || { echo 'Sysroot NDK não encontrado' >&2; exit 1; }
clang_args="--target=aarch64-linux-android28 --sysroot=$sysroot"
export BINDGEN_EXTRA_CLANG_ARGS_aarch64_linux_android="$clang_args"
env "BINDGEN_EXTRA_CLANG_ARGS_aarch64-linux-android=$clang_args" cargo ndk -t arm64-v8a -P 28 --link-builtins build --release --locked -p phoenix-loader
cargo build --release --locked -p patcher -p sigscan
for file in target/aarch64-linux-android/release/{libphoenix.so,libshadowhook_nothing.so} target/release/{patcher,sigscan}; do
  test -s "$file" || { echo "Artefato ausente: $file" >&2; exit 1; }
done
