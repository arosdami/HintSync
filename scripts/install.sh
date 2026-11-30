#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
EXT_DIR="${HOME}/.vscode/extensions"
TARGET="${EXT_DIR}/arosdami.hint-sync-1.0.0"

mkdir -p "${EXT_DIR}"
rm -rf "${EXT_DIR}"/arosdami.hint-sync-* "${EXT_DIR}"/arosdami.chessgl-hint-sync-*

mkdir -p "${TARGET}/src"
cp "${ROOT}/package.json" "${TARGET}/package.json"
cp "${ROOT}/README.md" "${TARGET}/README.md"
cp "${ROOT}/LICENSE" "${TARGET}/LICENSE"
[ -f "${ROOT}/logo.png" ] && cp "${ROOT}/logo.png" "${TARGET}/logo.png"
cp "${ROOT}/src/extension.js" "${TARGET}/src/extension.js"

echo "HintSync installed to: ${TARGET}"
echo "Reload VS Code (Ctrl+Shift+P -> Developer: Reload Window)."
