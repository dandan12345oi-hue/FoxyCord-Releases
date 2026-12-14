#!/usr/bin/env bash
# Linux host. Uses the upstream toolchain and user-supplied compatible Phoenix APK splits.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root"
if (( $# < 2 )); then echo "Uso: $0 base.apk config.arm64_v8a.apk [outros splits.apk]"; exit 2; fi
for bin in cargo tsc node unzip; do command -v "$bin" >/dev/null || { echo "Dependência ausente: $bin"; exit 1; }; done
: "${ANDROID_NDK_ROOT:?Defina ANDROID_NDK_ROOT ou use nix develop}"
for apk in "$@"; do [[ -f "$apk" ]] || { echo "APK ausente: $apk"; exit 1; }; done
# Refuse any input containing a different Android native ABI.
libs=$(for apk in "$@"; do unzip -Z1 "$apk"; done)
if ! grep -Eq '^lib/arm64-v8a/(libapp|liblibdiscord_wasm_host)\.so$' <<< "$libs"; then echo 'Split ARM64 compatível não encontrado'; exit 1; fi
if grep -Eq '^lib/(armeabi-v7a|x86|x86_64)/' <<< "$libs"; then echo 'Forneça somente splits ARM64'; exit 1; fi
bash foxy/build-plugins.sh
export BINDGEN_EXTRA_CLANG_ARGS_aarch64_linux_android="--target=aarch64-linux-android28 --sysroot=$ANDROID_NDK_ROOT/toolchains/llvm/prebuilt/linux-x86_64/sysroot"
env 'BINDGEN_EXTRA_CLANG_ARGS_aarch64-linux-android'="$BINDGEN_EXTRA_CLANG_ARGS_aarch64_linux_android" cargo ndk -t arm64-v8a -P 28 --link-builtins build --release -p phoenix-loader
cargo build --release -p patcher
loader=target/aarch64-linux-android/release/libphoenix.so
probe=target/aarch64-linux-android/release/libshadowhook_nothing.so
[[ -f "$loader" && -f "$probe" ]] || { echo 'Bibliotecas nativas ausentes'; exit 1; }
mkdir -p foxy/out
args=(); for plugin in foxy/dist/foxy-*.js; do args+=(--plugin "$plugin"); done
# Separate package from official Discord. Uses upstream test signing, NOT a private release key.
target/release/patcher --merge --package com.foxycord.android --label FoxyCord --out foxy/out/FoxyCord-0.6.3-alpha.apk --loader "$loader" --lib "$probe" "${args[@]}" "$@"
echo 'APK gerado. Não instale em conta principal antes de validar assinatura e compatibilidade.'
