#!/usr/bin/env bash
set -euo pipefail
root=$(cd "$(dirname "$0")" && pwd)
platform=$1
tools=$2
output=$3
mkdir -p "$output/classes" "$output/dex"
java -m jdk.compiler/com.sun.tools.javac.Main -source 8 -target 8 -Xlint:-options \
  -classpath "$platform" -d "$output/classes" "$root/src/foxy/date/DatePickerActivity.java"
"$tools/d8" --release --lib "$platform" --min-api 24 --output "$output/dex" \
  "$output/classes/foxy/date/DatePickerActivity.class"
"$tools/aapt2" link --manifest "$root/AndroidManifest.xml" -I "$platform" \
  --min-sdk-version 24 --target-sdk-version 36 -o "$output/fragment.apk"
