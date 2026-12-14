#!/usr/bin/env bash
set -euo pipefail
# ADB on a paired computer; no reset or mutation of the device.
package=${1:-com.foxycord.android}
[[ "$package" =~ ^[a-zA-Z0-9_.]+$ ]] || exit 2
adb shell dumpsys meminfo "$package"
adb shell dumpsys gfxinfo "$package"
adb shell dumpsys cpuinfo | grep -F "$package" || true
adb shell dumpsys thermalservice
