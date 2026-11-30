#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VSIX="${ROOT}/hint-sync.vsix"
EXT_DIR="${HOME}/.vscode/extensions"
VERSION="1.1.1"
FOLDER_NAME="arosdami.hint-sync-${VERSION}"
TARGET="${EXT_DIR}/${FOLDER_NAME}"

if [ ! -f "${ROOT}/package.json" ]; then
  echo "[ERROR] Could not find package.json. Extract the archive first!"
  exit 1
fi

if command -v code >/dev/null 2>&1 && [ -f "${VSIX}" ]; then
  echo "Found VS Code CLI. Installing via official VSIX installer..."
  code --uninstall-extension arosdami.chessgl-hint-sync >/dev/null 2>&1 || true
  if code --install-extension "${VSIX}" --force; then
    echo "Done! Reload VS Code (Ctrl+Shift+P -> Developer: Reload Window)."
    exit 0
  fi
fi

mkdir -p "${EXT_DIR}"
rm -rf "${EXT_DIR}"/arosdami.hint-sync-* "${EXT_DIR}"/arosdami.chessgl-hint-sync-*

mkdir -p "${TARGET}/src"
cp "${ROOT}/package.json" "${TARGET}/package.json"
cp "${ROOT}/README.md" "${TARGET}/README.md"
cp "${ROOT}/LICENSE" "${TARGET}/LICENSE"
[ -f "${ROOT}/logo.png" ] && cp "${ROOT}/logo.png" "${TARGET}/logo.png"
cp "${ROOT}/src/extension.js" "${TARGET}/src/extension.js"

if command -v python3 >/dev/null 2>&1; then
  python3 - "${EXT_DIR}" "${FOLDER_NAME}" "${VERSION}" <<'PY'
import json, os, sys, time
ext_dir, folder, version = sys.argv[1], sys.argv[2], sys.argv[3]
reg = os.path.join(ext_dir, "extensions.json")
full = os.path.join(ext_dir, folder)
items = []
if os.path.exists(reg):
    try:
        items = json.load(open(reg, "r", encoding="utf-8"))
    except Exception:
        items = []
items = [x for x in items if x.get("identifier", {}).get("id") not in ("arosdami.hint-sync", "arosdami.chessgl-hint-sync")]
items.append({
    "identifier": {"id": "arosdami.hint-sync"},
    "version": version,
    "location": {"$mid": 1, "path": full, "scheme": "file"},
    "relativeLocation": folder,
    "metadata": {"installedTimestamp": int(time.time() * 1000), "source": "vsix"}
})
with open(reg, "w", encoding="utf-8") as f:
    json.dump(items, f)
PY
fi

echo "HintSync installed to: ${TARGET}"
echo "Restart VS Code (or Ctrl+Shift+P -> Developer: Reload Window)."
