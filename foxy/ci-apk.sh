#!/usr/bin/env bash
# Build only from the checked-in verified Phoenix manifest, never an arbitrary latest APK.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${ANDROID_SDK_ROOT:?Use nix develop}"
tools="$ANDROID_SDK_ROOT/build-tools/36.0.0"
for tool in apksigner aapt2 zipalign; do test -x "$tools/$tool"; done
# Upstream Android signing certificate recorded in the original verification workflow.
cert=3c39d23cf9367849a5c699395647fe0e5bfea5a1f1f40d8c717ddc70f8bfa113
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
out_dir=${FOXY_OUT_DIR:-foxy/out}
mkdir -p "$out_dir"
rm -f "$out_dir/FoxyCord-0.6.3-alpha.apk" "$out_dir/SHA256SUMS.txt" "$out_dir/build-info.txt"
# Validate the pinned manifest and produce a fixed, explicit ARM64 split plan.
python3 foxy/ci-manifest.py > "$work/plan"
version=$(python3 -c 'import json; print(json.load(open("web/discord.json"))["android"]["versionCode"])')
apks=()
while IFS=$'\t' read -r name url hash size; do
  file="$work/$name.apk"
  if [[ -n ${FOXY_APK_DIR:-} ]]; then
    ln -- "$FOXY_APK_DIR/$name.apk" "$file" 2>/dev/null ||
      cp -- "$FOXY_APK_DIR/$name.apk" "$file"
  else
    curl --proto '=https' --tlsv1.2 --fail --silent --show-error --location \
      --retry 5 --retry-max-time 900 --connect-timeout 60 --max-time 600 --output "$file" "$url"
  fi
  [[ $(stat -c %s "$file") == "$size" ]] || { echo "Tamanho divergente: $name" >&2; exit 1; }
  printf '%s  %s\n' "$hash" "$file" | sha256sum --check --status
  certs=$("$tools/apksigner" verify --print-certs "$file" | sed -n 's/^Signer #[0-9]* certificate SHA-256 digest: //p' | sort -u)
  [[ "$certs" == "$cert" ]] || { echo "Certificado inesperado: $name" >&2; exit 1; }
  apks+=("$file")
done < "$work/plan"
# Use the exact upstream compatibility checks before patching.
if ! unzip -p "$work/config.arm64_v8a.apk" lib/arm64-v8a/libapp.so > "$work/guest.so"; then
  unzip -p "$work/config.arm64_v8a.apk" lib/arm64-v8a/liblibdiscord_wasm_host.so > "$work/guest.so"
fi
test -s "$work/guest.so"
target/release/sigscan "$work/guest.so" check
unlink "$work/guest.so"
python3 scripts/extract-schema.py "$work/base.apk" --check
target/release/patcher --check-host "$work/base.apk"
native_dir=${FOXY_NATIVE_DIR:-target/aarch64-linux-android/release}
plugins=()
for name in ai audio center media themes tools; do
  file="foxy/dist/foxy-$name.js"; test -s "$file"; plugins+=(--plugin "$file")
done
target/release/patcher --merge --package com.foxycord.android --label FoxyCord --out "$work/patched.apk" \
  --loader "$native_dir/libphoenix.so" \
  --lib "$native_dir/libshadowhook_nothing.so" "${plugins[@]}" "${apks[@]}"
bash foxy/android-date/build-fragment.sh "$ANDROID_SDK_ROOT/platforms/android-36/android.jar" "$tools" "$work/calendar"
python3 foxy/android-background/merge-apk.py "$work/patched.apk" "$work/calendar/fragment.apk" \
  "$work/calendar/dex/classes.dex" "$work/with-calendar.apk"
unlink "$work/patched.apk"
# Re-sign with a private release key, or a fresh disposable test key. Never publish the upstream public test signature.
if [[ -n ${FOXY_KEYSTORE_BASE64:-} ]]; then
  : "${FOXY_STORE_PASSWORD:?Secret ausente}" "${FOXY_KEY_ALIAS:?Secret ausente}" "${FOXY_KEY_PASSWORD:?Secret ausente}"
  printf '%s' "$FOXY_KEYSTORE_BASE64" | base64 --decode > "$work/key.jks"
  signing=private
else
  [[ -z ${FOXY_STORE_PASSWORD:-}${FOXY_KEY_ALIAS:-}${FOXY_KEY_PASSWORD:-} ]] || { echo 'Secrets de assinatura incompletos'; exit 1; }
  export FOXY_STORE_PASSWORD=$(python3 -c 'import secrets; print(secrets.token_hex(24))')
  export FOXY_KEY_PASSWORD="$FOXY_STORE_PASSWORD" FOXY_KEY_ALIAS=foxy-test
  keytool -genkeypair -keystore "$work/key.jks" -storetype PKCS12 -storepass:env FOXY_STORE_PASSWORD -keypass:env FOXY_KEY_PASSWORD -alias "$FOXY_KEY_ALIAS" -keyalg RSA -keysize 3072 -validity 365 -dname 'CN=FoxyCord Test' >/dev/null 2>&1
  signing=disposable-test
  echo '::warning::Chave de teste descartável: para atualizar sem reinstalar, configure os secrets de assinatura.'
fi
chmod 600 "$work/key.jks"
"$tools/zipalign" -P 16 -f 4 "$work/with-calendar.apk" "$work/aligned.apk"
unlink "$work/with-calendar.apk"
apk="$out_dir/FoxyCord-0.6.3-alpha.apk"
"$tools/apksigner" sign --ks "$work/key.jks" --ks-key-alias "$FOXY_KEY_ALIAS" --ks-pass env:FOXY_STORE_PASSWORD --key-pass env:FOXY_KEY_PASSWORD --v4-signing-enabled false --out "$apk" "$work/aligned.apk"
"$tools/apksigner" verify --verbose --print-certs "$apk"
"$tools/zipalign" -c -P 16 4 "$apk"
"$tools/aapt2" dump badging "$apk" > "$work/badging"
grep -q "^package: name='com.foxycord.android'" "$work/badging"
python3 - "$apk" <<'PY'
import sys,zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
    assert z.testzip() is None, 'APK ZIP CRC inválido'
    libs=[n for n in z.namelist() if n.startswith('lib/') and n.endswith('.so')]
    assert libs and all(n.startswith('lib/arm64-v8a/') for n in libs), 'ABI inesperada'
    assert 'lib/arm64-v8a/libplm.so' in libs, 'Loader ausente'
PY
(cd "$out_dir" && sha256sum FoxyCord-0.6.3-alpha.apk > SHA256SUMS.txt)
printf 'FoxyCord 0.6.3 Alpha\nPhoenix versionCode: %s\nCommit: %s\nSigning: %s\nABI: arm64-v8a\n' "$version" "${GITHUB_SHA:-local}" "$signing" > "$out_dir/build-info.txt"
