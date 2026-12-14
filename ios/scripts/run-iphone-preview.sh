#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
IOS_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
REPO_DIR="$(cd "${IOS_DIR}/.." && pwd)"
BUILD_DIR="${IOS_DIR}/build"
APP_DIR="${BUILD_DIR}/ActivatorPreview.app"
CONTENTS_DIR="${APP_DIR}/Contents"
MACOS_DIR="${CONTENTS_DIR}/MacOS"
RESOURCES_DIR="${CONTENTS_DIR}/Resources"

echo "[1/2] Building macOS native iPhone 14 Pro Preview (ActivatorPreview.app)..."
rm -rf "${APP_DIR}"
mkdir -p "${MACOS_DIR}" "${RESOURCES_DIR}"

cat > "${CONTENTS_DIR}/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>ko</string>
  <key>CFBundleDisplayName</key>
  <string>Activator iPhone Preview</string>
  <key>CFBundleExecutable</key>
  <string>ActivatorPreview</string>
  <key>CFBundleIdentifier</key>
  <string>dev.ba.activator.preview</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>Activator Preview</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>0.1.0</string>
  <key>CFBundleVersion</key>
  <string>1</string>
  <key>NSHighResolutionCapable</key>
  <true/>
  <key>NSAppTransportSecurity</key>
  <dict>
    <key>NSAllowsLocalNetworking</key>
    <true/>
    <key>NSAllowsArbitraryLoadsInWebContent</key>
    <true/>
  </dict>
</dict>
</plist>
PLIST

xcrun --sdk macosx swiftc \
  -parse-as-library \
  -O \
  -framework AppKit \
  -framework WebKit \
  "${IOS_DIR}/Sources/ActivatorMacPreview.swift" \
  -o "${MACOS_DIR}/ActivatorPreview"

codesign --force --sign - --timestamp=none "${APP_DIR}"

if [[ "${1:-}" == "--build-only" ]]; then
  echo "Built: ${APP_DIR}"
  exit 0
fi

echo "[2/2] Launching ActivatorPreview.app on desktop..."
pkill -f "ActivatorPreview.app/Contents/MacOS/ActivatorPreview" 2>/dev/null || true
sleep 0.3
open "${APP_DIR}"
osascript -e 'tell application "ActivatorPreview" to activate' 2>/dev/null || true
echo "Launched: ${APP_DIR}"
