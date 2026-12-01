<div align="center">
  <img src="logo.png" alt="HintSync logo" width="600" />


**Dual-Screen Companion Extension for Visual Studio Code**

Keep clean source code on Monitor 1 and 1:1 line-annotated study notes on Monitor 2 — with automatic tab switching, bidirectional scroll sync, and active-line highlighting.

[![VS Code](https://img.shields.io/badge/VS%20Code-1.85+-007ACC?style=for-the-badge&logo=visualstudiocode&logoColor=white)](https://code.visualstudio.com/)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero-2ea44f?style=for-the-badge)](#installation)
[![License: MIT](https://img.shields.io/badge/License-MIT-F4B400?style=for-the-badge)](LICENSE)

</div>

---

## Why HintSync?

When studying a codebase, preparing for a code review / university defense, or onboarding to a new project, you often want:
- **Clean, uncluttered production code** on your primary screen (`src/`), and
- **Detailed line-by-line explanations** at the exact same line numbers on your second monitor (`docs/hint/`).

**HintSync** pairs both directories across two VS Code windows automatically:

```text
  Monitor 1 (Main Window)                     Monitor 2 (Hint Window)
 ┌─────────────────────────────────┐         ┌─────────────────────────────────────────┐
 │ main.c | ai.c | tabla.c | ...   │ ◄─tab─► │ main.c | ai.c | tabla.c | ...           │
 ├─────────────────────────────────┤         ├─────────────────────────────────────────┤
 │ 15 │ int eval(Board *b) {       │ ◄scroll►│ 15 │ int eval(Board *b) { // ...        │
 │ 16 │►    int score = 0;         │ ◄─line─►│ 16 │██   int score = 0;   // explains.. │
 │ 17 │     ...                    │         │ 17 │     ...              // ...        │
 └─────────────────────────────────┘         └─────────────────────────────────────────┘
```

---

## Features

- **One-Click Dual-Window Launch:** Opens all clean source files in Window 1 and all matching annotated files in a separate Window 2 (ready to drag onto your second monitor).
- **Bidirectional Tab Sync:** Clicking any tab in Window 1 immediately switches Window 2 to its matching companion file (and vice versa).
- **Bidirectional Scroll Sync:** Scrolling either window keeps the top visible line aligned in both windows.
- **Active-Line Highlighting:** Clicking or moving the cursor highlights the exact same line in the companion window.
- **Color-Coded Hint Badges (`MIT:` / `WHAT:`, `ELEMZÉS:` / `DETAILS:`, `MIÉRT:` / `WHY:`, `C11:`, `[token]`):** Automatically renders structured comment-only study sheets with distinct colored pills and muted `//` prefixes in the Hint window.
- **Color-Coded Hint Badges (v1.2.0):** Automatically highlights `MIT:`/`WHAT:` (cyan), `ELEMZÉS:`/`DETAILS:` (gold), `[token]` (mint green), `MIÉRT:`/`WHY:` (coral), and `C11:` (emerald) badges in Hint windows — perfect for comment-only 1:1 study sheets!
- **Hidden Hint Folder Support:** Works seamlessly even when `docs/hint` is hidden from VS Code's Explorer and Search (`files.exclude` / `search.exclude`).
- **Works With Any Folder Layout & Language:** Supports `src/`, custom folders (`app/`, `lib/`, ...), or files sitting directly in the **project root (`.`)** — with an interactive folder picker if `src/` does not exist. Supports C, C++, Python, JavaScript, TypeScript, Java, Rust, Go, etc., including nested subdirectories.
- **Workspace Auto-Start:** Built-in command generates a `.code-workspace` file that remembers your dual-monitor layout and starts synced automatically.
- **Zero Dependencies:** Pure Node.js + VS Code API — installs in seconds without `npm install`.

---

## Installation

### Option 1: 2-Click Install Inside VS Code (Recommended — No Terminal Needed!)

1. Download **[`hint-sync.vsix`](https://github.com/arosdami/HintSync/raw/main/hint-sync.vsix)** directly from this repository.
2. Open VS Code → click the **Extensions** icon (`Ctrl+Shift+X`).
3. Click **`...`** (three dots in the top-right corner of the Extensions panel) → **`Install from VSIX...`** → select `hint-sync.vsix`.
4. Reload VS Code if prompted — done!

### Option 2: One-Click Local Script

> **Note:** If you downloaded a ZIP from GitHub, **extract the ZIP first** before running the install script.

**Windows:**
```bat
git clone https://github.com/arosdami/HintSync.git
cd HintSync
scripts\install.bat
```

**macOS / Linux:**
```bash
git clone https://github.com/arosdami/HintSync.git
cd HintSync
chmod +x scripts/install.sh
./scripts/install.sh
```

Then reload VS Code (`Ctrl+Shift+P` → **`Developer: Reload Window`**).

### Option 3: Rebuild `.vsix` Yourself

```bash
node scripts/build-vsix.js
code --install-extension hint-sync.vsix --force
```

---

## Quick Start

### Fastest Way: 1-Click Setup Wizard (Works with or without `src/`)

1. Open any project folder in VS Code.
2. Press `Ctrl+Shift+P` → run **`HintSync: Quick Setup (Choose Folder + Mirror + 2 Windows)`**.
3. Pick your source folder (e.g. `. (Project Root)` if you don't have a `src/` folder, or `src`, `app`, etc.).
4. HintSync automatically mirrors your code files into `docs/hint/`, generates a `<Project>.code-workspace` file, and opens the 2-window layout!
5. Drag the second window onto your second monitor and start writing line-for-line notes in `docs/hint/` at the exact same line numbers.

### Manual Step-by-Step

1. Open your project in VS Code.
2. *(Optional)* If your source code is not in `src/`, either set `"hintSync.sourceDir": "."` (for project root) / `"app"` in Settings, or just click **`HintSync: 2 Windows`** — HintSync will prompt you to pick the folder automatically.
3. Run `Ctrl+Shift+P` → **`HintSync: Mirror Source Files to Hint Folder`** to copy your source files into `docs/hint/` as a starting template (existing files are never overwritten; binary files and `docs/hint/` itself are automatically skipped).
4. Add your inline comments/explanations in `docs/hint/` while keeping the **same line numbers** as your source files.
5. Click **`HintSync: 2 Windows`** in the bottom-right status bar (or run `Ctrl+Shift+P` → **`HintSync: Open Dual-Window Mode (Source + Hint)`**).
6. Drag the second window onto your second monitor.
7. *(Recommended)* Run `Ctrl+Shift+P` → **`HintSync: Generate Dual-Screen Workspace File`** to create a `<Project>.code-workspace` file. Opening that file automatically launches the hidden-folder, dual-monitor synced setup!

---

## Commands

| Command | Description |
|---|---|
| `HintSync: Quick Setup (Choose Folder + Mirror + 2 Windows)` | Interactive wizard: pick source folder (including `.` root), mirror files to `docs/hint/`, create `.code-workspace`, and launch 2 windows. |
| `HintSync: Open Dual-Window Mode (Source + Hint)` | Closes old tabs and opens all paired files split cleanly across 2 windows. Prompts to pick folder or mirror if not set up yet. |
| `HintSync: Toggle Sync On / Off` | Pauses or resumes tab, scroll, and highlight synchronization (also clickable in the status bar). |
| `HintSync: Mirror Source Files to Hint Folder` | Copies missing text/source files from `sourceDir` into `hintDir` preserving subfolder structure. |
| `HintSync: Generate Dual-Screen Workspace File` | Generates a ready-to-use `.code-workspace` with `autoOpenOnStart`, `explorer.autoReveal: false`, and hidden hint folder. |

---

## Settings

Configure in VS Code Settings (`Ctrl+,`) or inside your `.code-workspace` file:

| Setting | Default | Description |
|---|---|---|
| `hintSync.sourceDir` | `"src"` | Relative path to your clean source directory. Use `"."` if your code files are directly in the project root. |
| `hintSync.hintDir` | `"docs/hint"` | Relative path to your annotated companion directory. |
| `hintSync.autoOpenOnStart` | `false` | Automatically open the 2-window layout on workspace startup. |
| `hintSync.syncScroll` | `true` | Enable bidirectional vertical scroll synchronization. |
| `hintSync.highlightActiveLine` | `true` | Highlight the matching cursor line in the companion editor. |
| `hintSync.highlightColor` | `"rgba(240, 200, 70, 0.16)"` | CSS color for the companion line highlight. |
| `hintSync.colorizeHints` | `true` | Apply color-coded badges to `MIT:`/`WHAT:`, `ELEMZÉS:`/`DETAILS:`, `MIÉRT:`/`WHY:`, `C11:`, and `[token]` tags in Hint windows. |
| `hintSync.ignorePatterns` | `["node_modules", ".git", ".vscode", "build", "dist", "bin", "obj", "__pycache__", ".venv", "venv"]` | Folder or file names skipped when collecting/mirroring pairs. |

---

## Project Structure

```text
HintSync/
├── LICENSE
├── README.md
├── package.json
├── src/
│   └── extension.js
├── scripts/
│   ├── install.bat
│   ├── install.sh
│   └── uninstall.bat
└── example/
    └── sample.code-workspace
```

---

## Tips for Best Experience

- Press `Alt+Z` (Word Wrap) in the Hint window if your inline comments are long — the active-line highlight will always keep your eyes on the exact line.
- Keep `"explorer.autoReveal": false` and `"files.exclude": { "docs": true }` in your `.code-workspace` (generated automatically by `HintSync: Generate Dual-Screen Workspace File`) so clicking in the Hint window never pops open the Explorer sidebar.

---

## License

MIT License — see [LICENSE](LICENSE).
