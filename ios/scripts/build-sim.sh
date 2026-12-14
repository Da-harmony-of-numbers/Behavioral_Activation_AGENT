#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
IOS_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
REPO_DIR="$(cd "${IOS_DIR}/.." && pwd)"
BUILD_DIR="${IOS_DIR}/build"
APP_BUNDLE="${BUILD_DIR}/Activator.app"
BUNDLE_ID="dev.ba.activator"
DEVICE_NAME="${IOS_SIM_DEVICE:-iPhone 14 Pro}"

ARCH="$(uname -m)"
SDK_PATH="$(xcrun --sdk iphonesimulator --show-sdk-path)"
SDK_VER="$(xcrun --sdk iphonesimulator --show-sdk-version)"
TARGET="${ARCH}-apple-ios${SDK_VER}-simulator"

echo "[1/4] Preparing Activator.app bundle (${TARGET})..."
rm -rf "${APP_BUNDLE}"
mkdir -p "${APP_BUNDLE}"
cp "${IOS_DIR}/Info.plist" "${APP_BUNDLE}/Info.plist"

# Crop the official Triple-L globe square emblem from activator-logo.png for iOS home screen icons
swift - "${REPO_DIR}/web/public/activator-logo.png" "${APP_BUNDLE}" <<'SWIFT'
import AppKit
import Foundation

let logoURL = URL(fileURLWithPath: CommandLine.arguments[1])
let outDir = URL(fileURLWithPath: CommandLine.arguments[2])

guard let data = try? Data(contentsOf: logoURL),
      let rep = NSBitmapImageRep(data: data),
      let cgFull = rep.cgImage else {
    fputs("Failed to load activator-logo.png\n", stderr)
    exit(1)
}

let cropW = min(cgFull.width, Int(Double(cgFull.height) * 1.05))
let markCG = cgFull.cropping(to: CGRect(x: 0, y: 0, width: cropW, height: cgFull.height)) ?? cgFull

for (name, px) in [("AppIcon60x60@2x.png", 120), ("AppIcon60x60@3x.png", 180)] {
    guard let bmp = NSBitmapImageRep(
        bitmapDataPlanes: nil,
        pixelsWide: px,
        pixelsHigh: px,
        bitsPerSample: 8,
        samplesPerPixel: 4,
        hasAlpha: true,
        isPlanar: false,
        colorSpaceName: .deviceRGB,
        bytesPerRow: 0,
        bitsPerPixel: 0
    ), let ctx = NSGraphicsContext(bitmapImageRep: bmp)?.cgContext else { continue }

    ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
    ctx.fill(CGRect(x: 0, y: 0, width: px, height: px))

    let inner = Double(px) * 0.68
    let ratio = min(inner / Double(markCG.width), inner / Double(markCG.height))
    let drawW = Double(markCG.width) * ratio
    let drawH = Double(markCG.height) * ratio
    let drawRect = CGRect(
        x: (Double(px) - drawW) / 2.0,
        y: (Double(px) - drawH) / 2.0,
        width: drawW,
        height: drawH
    )
    ctx.interpolationQuality = .high
    ctx.draw(markCG, in: drawRect)

    if let png = bmp.representation(using: .png, properties: [:]) {
        try? png.write(to: outDir.appendingPathComponent(name))
    }
}
SWIFT

echo "[2/4] Compiling Swift sources with Xcode iphonesimulator SDK..."
xcrun --sdk iphonesimulator swiftc \
  -parse-as-library \
  -target "${TARGET}" \
  -sdk "${SDK_PATH}" \
  -O \
  -framework UIKit \
  -framework WebKit \
  "${IOS_DIR}/Sources/ActivatorApp.swift" \
  -o "${APP_BUNDLE}/Activator"

codesign --force --sign - --timestamp=none "${APP_BUNDLE}"
echo "Built: ${APP_BUNDLE}"

if [[ "${1:-}" == "--build-only" ]]; then
  exit 0
fi

echo "[3/4] Booting iOS Simulator (${DEVICE_NAME})..."
UDID="$(xcrun simctl list devices available | grep -F "    ${DEVICE_NAME} (" | head -n 1 | sed -E 's/.*\(([0-9A-F-]+)\).*/\1/')"
if [[ -z "${UDID}" ]]; then
  UDID="$(xcrun simctl list devices available | grep -E 'iPhone' | head -n 1 | sed -E 's/.*\(([0-9A-F-]+)\).*/\1/')"
fi

SIM_APP="$(xcode-select -p)/Applications/Simulator.app"
xcrun simctl boot "${UDID}" 2>/dev/null || true
open -a "${SIM_APP}" --args -CurrentDeviceUDID "${UDID}"
xcrun simctl bootstatus "${UDID}" -b

echo "[4/4] Installing and launching ${BUNDLE_ID} on ${UDID}..."
xcrun simctl terminate "${UDID}" "${BUNDLE_ID}" 2>/dev/null || true
xcrun simctl install "${UDID}" "${APP_BUNDLE}"
xcrun simctl launch "${UDID}" "${BUNDLE_ID}"
echo "Launched ${BUNDLE_ID} on Simulator (${UDID})"
