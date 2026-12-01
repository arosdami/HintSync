const vscode = require('vscode');
const path = require('path');
const fs = require('fs');

const BINARY_EXTS = new Set([
    '.exe', '.dll', '.so', '.dylib', '.o', '.obj', '.a', '.lib', '.pdb',
    '.png', '.jpg', '.jpeg', '.gif', '.bmp', '.ico', '.webp', '.svg',
    '.pdf', '.zip', '.tar', '.gz', '.7z', '.rar', '.vsix',
    '.mp3', '.wav', '.ogg', '.mp4', '.avi', '.ttf', '.otf', '.woff', '.woff2',
    '.pyc', '.class', '.jar', '.code-workspace'
]);

let enabled = true;
let srcColumn = vscode.ViewColumn.One;
let hintColumn = undefined;
let syncingScroll = false;
let scrollTimer = null;
let switchingTab = false;
let statusBarToggle = null;
let statusBarOpenAll = null;
let lineHighlight = null;
let hintDecos = null;

function norm(p) {
    return path.normalize(p).replace(/\\/g, '/').toLowerCase();
}

function normRel(p) {
    const cleaned = (p || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    return cleaned === '.' ? '' : cleaned;
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function getSettings() {
    const cfg = vscode.workspace.getConfiguration('hintSync');
    return {
        sourceDir: normRel(cfg.get('sourceDir', 'src')),
        hintDir: normRel(cfg.get('hintDir', 'docs/hint')) || 'docs/hint',
        autoOpenOnStart: cfg.get('autoOpenOnStart', false),
        syncScroll: cfg.get('syncScroll', true),
        highlightActiveLine: cfg.get('highlightActiveLine', true),
        highlightColor: cfg.get('highlightColor', 'rgba(240, 200, 70, 0.16)'),
        colorizeHints: cfg.get('colorizeHints', true),
        ignorePatterns: cfg.get('ignorePatterns', [
            'node_modules', '.git', '.vscode', 'build', 'dist', 'bin', 'obj', '__pycache__', '.venv', 'venv'
        ])
    };
}

function getWorkspaceRoot(filePath) {
    if (filePath) {
        const folder = vscode.workspace.getWorkspaceFolder(vscode.Uri.file(filePath));
        if (folder) return folder.uri.fsPath;
    }
    if (vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length > 0) {
        return vscode.workspace.workspaceFolders[0].uri.fsPath;
    }
    return null;
}

function resolveDir(root, relDir) {
    return relDir ? path.join(root, relDir) : root;
}

function relativeInside(root, filePath, dirRel) {
    if (!root) return null;
    const baseDir = resolveDir(root, dirRel);
    const rel = path.relative(baseDir, filePath).replace(/\\/g, '/');
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
    return rel;
}

function isHintFile(filePath) {
    const root = getWorkspaceRoot(filePath);
    const { hintDir } = getSettings();
    return relativeInside(root, filePath, hintDir) !== null;
}

function isSourceFile(filePath) {
    if (isHintFile(filePath)) return false;
    const root = getWorkspaceRoot(filePath);
    const { sourceDir } = getSettings();
    return relativeInside(root, filePath, sourceDir) !== null;
}

function findPartnerPath(filePath) {
    const root = getWorkspaceRoot(filePath);
    if (!root) return null;

    const { sourceDir, hintDir } = getSettings();

    const hintRel = relativeInside(root, filePath, hintDir);
    if (hintRel !== null) {
        const candidate = path.join(resolveDir(root, sourceDir), hintRel);
        return fs.existsSync(candidate) ? candidate : null;
    }

    const srcRel = relativeInside(root, filePath, sourceDir);
    if (srcRel !== null) {
        const candidate = path.join(resolveDir(root, hintDir), srcRel);
        return fs.existsSync(candidate) ? candidate : null;
    }

    return null;
}

function walkFiles(dirPath, rootDir, skipAbsNorm, ignoreSet, out) {
    if (!fs.existsSync(dirPath)) return;
    if (skipAbsNorm && norm(dirPath) === skipAbsNorm) return;

    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const entry of entries) {
        if (ignoreSet.has(entry.name.toLowerCase())) continue;
        const full = path.join(dirPath, entry.name);
        if (skipAbsNorm && norm(full) === skipAbsNorm) continue;

        if (entry.isDirectory()) {
            walkFiles(full, rootDir, skipAbsNorm, ignoreSet, out);
        } else if (entry.isFile()) {
            const ext = path.extname(entry.name).toLowerCase();
            if (BINARY_EXTS.has(ext)) continue;
            out.push(path.relative(rootDir, full).replace(/\\/g, '/'));
        }
    }
}

function compareRelPaths(a, b) {
    const aIsMain = /^(main|index|app)\.[^/]+$/i.test(a);
    const bIsMain = /^(main|index|app)\.[^/]+$/i.test(b);
    if (aIsMain && !bIsMain) return -1;
    if (!aIsMain && bIsMain) return 1;

    const baseA = a.replace(/\.[^./]+$/, '');
    const baseB = b.replace(/\.[^./]+$/, '');
    if (baseA !== baseB) return baseA.localeCompare(baseB);

    if (a.endsWith('.h') && !b.endsWith('.h')) return -1;
    if (!a.endsWith('.h') && b.endsWith('.h')) return 1;
    return a.localeCompare(b);
}

function collectAllPairs(root) {
    const { sourceDir, hintDir, ignorePatterns } = getSettings();
    const srcBase = resolveDir(root, sourceDir);
    const hintBase = resolveDir(root, hintDir);
    if (!fs.existsSync(srcBase) || !fs.existsSync(hintBase)) return [];

    const ignoreSet = new Set(ignorePatterns.map((p) => p.toLowerCase()));
    const srcFiles = [];
    walkFiles(srcBase, srcBase, norm(hintBase), ignoreSet, srcFiles);

    return srcFiles
        .filter((rel) => fs.existsSync(path.join(hintBase, rel)))
        .sort(compareRelPaths)
        .map((rel) => ({
            rel,
            src: path.join(srcBase, rel),
            hint: path.join(hintBase, rel)
        }));
}

async function promptSourceDirIfMissing(root) {
    const { sourceDir, hintDir, ignorePatterns } = getSettings();
    const srcBase = resolveDir(root, sourceDir);
    if (fs.existsSync(srcBase)) return sourceDir;

    const ignoreSet = new Set(ignorePatterns.map((p) => p.toLowerCase()));
    const topHint = hintDir.split('/')[0].toLowerCase();
    ignoreSet.add(topHint);

    const items = [
        {
            label: '. (Project Root)',
            description: 'Use files directly inside the workspace root folder',
            value: '.'
        }
    ];

    const entries = fs.readdirSync(root, { withFileTypes: true });
    for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        if (entry.name.startsWith('.') || ignoreSet.has(entry.name.toLowerCase())) continue;
        items.push({
            label: entry.name,
            description: `Use "${entry.name}/" as the source folder`,
            value: entry.name
        });
    }

    const picked = await vscode.window.showQuickPick(items, {
        placeHolder: `Folder "${sourceDir}" not found. Select your project's source folder:`
    });
    if (!picked) return null;

    await vscode.workspace
        .getConfiguration('hintSync')
        .update('sourceDir', picked.value, vscode.ConfigurationTarget.Workspace);

    return normRel(picked.value);
}

function findGroupByPredicate(predicate, excludeColumn) {
    for (const ed of vscode.window.visibleTextEditors) {
        if (ed.document.uri.scheme === 'file' &&
            predicate(ed.document.uri.fsPath) &&
            ed.viewColumn !== excludeColumn) {
            return ed.viewColumn;
        }
    }

    for (const group of vscode.window.tabGroups.all) {
        if (group.viewColumn === excludeColumn) continue;
        for (const tab of group.tabs) {
            const uri = tab.input && tab.input.uri;
            if (uri && uri.scheme === 'file' && predicate(uri.fsPath)) {
                return group.viewColumn;
            }
        }
    }

    return null;
}

function findVisibleEditorByPath(targetPath) {
    const wanted = norm(targetPath);
    for (const ed of vscode.window.visibleTextEditors) {
        if (ed.document.uri.scheme === 'file' && norm(ed.document.uri.fsPath) === wanted) {
            return ed;
        }
    }
    return null;
}

function createHighlightDecoration() {
    if (lineHighlight) {
        lineHighlight.dispose();
    }
    const { highlightColor } = getSettings();
    lineHighlight = vscode.window.createTextEditorDecorationType({
        isWholeLine: true,
        backgroundColor: highlightColor
    });
}

function createHintColorDecorations() {
    disposeHintColorDecorations();
    hintDecos = {
        prefix: vscode.window.createTextEditorDecorationType({
            opacity: '0.28'
        }),
        sep: vscode.window.createTextEditorDecorationType({
            dark:  { color: 'rgba(148, 163, 184, 0.45)' },
            light: { color: 'rgba(100, 116, 139, 0.50)' }
        }),
        mitTag: vscode.window.createTextEditorDecorationType({
            fontWeight: '700',
            borderRadius: '3px',
            dark:  { color: '#38BDF8', backgroundColor: 'rgba(56, 189, 248, 0.16)' },
            light: { color: '#0369A1', backgroundColor: 'rgba(3, 105, 161, 0.12)' }
        }),
        mitText: vscode.window.createTextEditorDecorationType({
            fontWeight: '600',
            dark:  { color: '#F1F5F9' },
            light: { color: '#0F172A' }
        }),
        elemzesTag: vscode.window.createTextEditorDecorationType({
            fontWeight: '700',
            borderRadius: '3px',
            dark:  { color: '#FBBF24', backgroundColor: 'rgba(251, 191, 36, 0.16)' },
            light: { color: '#B45309', backgroundColor: 'rgba(180, 83, 9, 0.12)' }
        }),
        elemzesText: vscode.window.createTextEditorDecorationType({
            dark:  { color: '#CBD5E1' },
            light: { color: '#334155' }
        }),
        token: vscode.window.createTextEditorDecorationType({
            fontWeight: '600',
            borderRadius: '3px',
            dark:  { color: '#4ADE80', backgroundColor: 'rgba(74, 222, 128, 0.12)' },
            light: { color: '#15803D', backgroundColor: 'rgba(21, 128, 61, 0.10)' }
        }),
        miertTag: vscode.window.createTextEditorDecorationType({
            fontWeight: '700',
            borderRadius: '3px',
            dark:  { color: '#FB7185', backgroundColor: 'rgba(251, 113, 133, 0.18)' },
            light: { color: '#BE123C', backgroundColor: 'rgba(190, 18, 60, 0.12)' }
        }),
        miertText: vscode.window.createTextEditorDecorationType({
            dark:  { color: '#FFE4E6' },
            light: { color: '#881337' }
        }),
        c11Tag: vscode.window.createTextEditorDecorationType({
            fontWeight: '700',
            borderRadius: '3px',
            dark:  { color: '#34D399', backgroundColor: 'rgba(52, 211, 153, 0.18)' },
            light: { color: '#047857', backgroundColor: 'rgba(4, 120, 87, 0.12)' }
        }),
        c11Text: vscode.window.createTextEditorDecorationType({
            dark:  { color: '#67E8F9' },
            light: { color: '#0E7490' }
        })
    };
}

function disposeHintColorDecorations() {
    if (!hintDecos) return;
    for (const key of Object.keys(hintDecos)) {
        hintDecos[key].dispose();
    }
    hintDecos = null;
}

function applyHintColors(editor) {
    if (!hintDecos || !editor || editor.document.uri.scheme !== 'file') return;

    const clearAll = () => {
        for (const key of Object.keys(hintDecos)) {
            editor.setDecorations(hintDecos[key], []);
        }
    };

    const { colorizeHints } = getSettings();
    if (!colorizeHints || !isHintFile(editor.document.uri.fsPath)) {
        clearAll();
        return;
    }

    const buckets = {
        prefix: [], sep: [],
        mitTag: [], mitText: [],
        elemzesTag: [], elemzesText: [], token: [],
        miertTag: [], miertText: [],
        c11Tag: [], c11Text: []
    };

    const doc = editor.document;
    const tagRe = /(MIT:|WHAT:|ELEMZÉS:|DETAILS:|MIÉRT:|WHY:|C11:)/g;

    for (let line = 0; line < doc.lineCount; line++) {
        const text = doc.lineAt(line).text;
        if (!text.trim()) continue;

        const prefMatch = text.match(/^(\s*\/\/\s?)/);
        if (prefMatch) {
            buckets.prefix.push(new vscode.Range(line, 0, line, prefMatch[1].length));
        }

        const tags = [];
        tagRe.lastIndex = 0;
        let m;
        while ((m = tagRe.exec(text)) !== null) {
            tags.push({ label: m[1], start: m.index, end: m.index + m[1].length });
        }
        if (tags.length === 0) continue;

        for (let i = 0; i < tags.length; i++) {
            const cur = tags[i];
            const nextStart = (i + 1 < tags.length) ? tags[i + 1].start : text.length;

            // Find optional '|' separator right before the next tag
            let bodyEnd = nextStart;
            if (i + 1 < tags.length) {
                const pipeIdx = text.lastIndexOf('|', nextStart - 1);
                if (pipeIdx >= cur.end) {
                    buckets.sep.push(new vscode.Range(line, pipeIdx, line, pipeIdx + 1));
                    bodyEnd = pipeIdx;
                }
            }

            const tagRange = new vscode.Range(line, cur.start, line, cur.end);
            const bodyStart = cur.end;
            const bodyRange = new vscode.Range(line, bodyStart, line, bodyEnd);

            if (cur.label === 'MIT:' || cur.label === 'WHAT:') {
                buckets.mitTag.push(tagRange);
                if (bodyEnd > bodyStart) buckets.mitText.push(bodyRange);
            } else if (cur.label === 'ELEMZÉS:' || cur.label === 'DETAILS:') {
                buckets.elemzesTag.push(tagRange);
                if (bodyEnd > bodyStart) {
                    const seg = text.slice(bodyStart, bodyEnd);
                    const tokRe = /\[[^\]\n]+\]/g;
                    let last = 0;
                    let tm;
                    while ((tm = tokRe.exec(seg)) !== null) {
                        if (tm.index > last) {
                            buckets.elemzesText.push(new vscode.Range(line, bodyStart + last, line, bodyStart + tm.index));
                        }
                        buckets.token.push(new vscode.Range(line, bodyStart + tm.index, line, bodyStart + tm.index + tm[0].length));
                        last = tm.index + tm[0].length;
                    }
                    if (last < seg.length) {
                        buckets.elemzesText.push(new vscode.Range(line, bodyStart + last, line, bodyEnd));
                    }
                }
            } else if (cur.label === 'MIÉRT:' || cur.label === 'WHY:') {
                buckets.miertTag.push(tagRange);
                if (bodyEnd > bodyStart) buckets.miertText.push(bodyRange);
            } else if (cur.label === 'C11:') {
                buckets.c11Tag.push(tagRange);
                if (bodyEnd > bodyStart) buckets.c11Text.push(bodyRange);
            }
        }
    }

    for (const key of Object.keys(hintDecos)) {
        editor.setDecorations(hintDecos[key], buckets[key]);
    }
}

function applyHintColorsToAllVisible() {
    for (const ed of vscode.window.visibleTextEditors) {
        applyHintColors(ed);
    }
}

function syncScrollFrom(sourceEditor) {
    const { syncScroll } = getSettings();
    if (!enabled || !syncScroll || syncingScroll || switchingTab) return;
    if (!sourceEditor || sourceEditor.document.uri.scheme !== 'file') return;

    const partnerPath = findPartnerPath(sourceEditor.document.uri.fsPath);
    if (!partnerPath) return;

    const partnerEditor = findVisibleEditorByPath(partnerPath);
    if (!partnerEditor || partnerEditor === sourceEditor) return;

    const ranges = sourceEditor.visibleRanges;
    if (!ranges || ranges.length === 0) return;

    const maxLine = Math.max(0, partnerEditor.document.lineCount - 1);
    const topLine = Math.min(ranges[0].start.line, maxLine);
    const targetRange = new vscode.Range(topLine, 0, topLine, 0);

    syncingScroll = true;
    partnerEditor.revealRange(targetRange, vscode.TextEditorRevealType.AtTop);

    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => {
        syncingScroll = false;
    }, 60);
}

function syncActiveLineHighlight(sourceEditor) {
    const { highlightActiveLine } = getSettings();
    if (!enabled || !highlightActiveLine || !lineHighlight) return;
    if (!sourceEditor || sourceEditor.document.uri.scheme !== 'file') return;

    const partnerPath = findPartnerPath(sourceEditor.document.uri.fsPath);
    if (!partnerPath) return;

    const partnerEditor = findVisibleEditorByPath(partnerPath);
    if (!partnerEditor || partnerEditor === sourceEditor) return;

    const maxLine = Math.max(0, partnerEditor.document.lineCount - 1);
    const line = Math.min(sourceEditor.selection.active.line, maxLine);
    partnerEditor.setDecorations(lineHighlight, [new vscode.Range(line, 0, line, 0)]);
}

async function syncPartnerTab(activeEditor) {
    if (!enabled || switchingTab) return;
    if (!activeEditor || activeEditor.document.uri.scheme !== 'file') return;

    const fsPath = activeEditor.document.uri.fsPath;
    const isHint = isHintFile(fsPath);
    const isSrc = !isHint && isSourceFile(fsPath);
    if (!isSrc && !isHint) return;

    const partnerPath = findPartnerPath(fsPath);
    if (!partnerPath) return;

    if (isSrc) srcColumn = activeEditor.viewColumn;
    if (isHint) hintColumn = activeEditor.viewColumn;

    const existing = findVisibleEditorByPath(partnerPath);
    if (existing && existing.viewColumn !== activeEditor.viewColumn) {
        if (isSrc) hintColumn = existing.viewColumn;
        else srcColumn = existing.viewColumn;
        syncScrollFrom(activeEditor);
        syncActiveLineHighlight(activeEditor);
        return;
    }

    const targetCol = isSrc
        ? (findGroupByPredicate(isHintFile, activeEditor.viewColumn) || hintColumn)
        : (findGroupByPredicate(isSourceFile, activeEditor.viewColumn) || srcColumn);

    if (!targetCol || targetCol === activeEditor.viewColumn) return;

    switchingTab = true;
    try {
        const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(partnerPath));
        const partnerEd = await vscode.window.showTextDocument(doc, {
            viewColumn: targetCol,
            preserveFocus: true,
            preview: false
        });
        if (isSrc) hintColumn = partnerEd.viewColumn;
        else srcColumn = partnerEd.viewColumn;

        await sleep(40);
        syncScrollFrom(activeEditor);
        syncActiveLineHighlight(activeEditor);
    } finally {
        switchingTab = false;
    }
}

async function openAllSplitWindows() {
    const root = getWorkspaceRoot(null);
    if (!root) {
        vscode.window.showErrorMessage('HintSync: Open a project folder first.');
        return;
    }

    const chosen = await promptSourceDirIfMissing(root);
    if (chosen === null) return;

    const { sourceDir, hintDir } = getSettings();
    const pairs = collectAllPairs(root);
    if (pairs.length === 0) {
        const action = await vscode.window.showWarningMessage(
            `HintSync: No paired files found between "${sourceDir || '.'}" and "${hintDir}". Mirror source files into "${hintDir}" now?`,
            'Mirror Now',
            'Cancel'
        );
        if (action === 'Mirror Now') {
            const ok = await scaffoldHints();
            if (ok) {
                await openAllSplitWindows();
            }
        }
        return;
    }

    switchingTab = true;
    enabled = true;
    updateStatusBar();

    try {
        await vscode.commands.executeCommand('workbench.action.closeAllEditors');
        await sleep(120);

        for (const pair of pairs) {
            const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(pair.src));
            await vscode.window.showTextDocument(doc, {
                viewColumn: vscode.ViewColumn.One,
                preview: false,
                preserveFocus: false
            });
        }
        srcColumn = vscode.ViewColumn.One;

        const firstHintDoc = await vscode.workspace.openTextDocument(vscode.Uri.file(pairs[0].hint));
        await vscode.window.showTextDocument(firstHintDoc, {
            viewColumn: vscode.ViewColumn.Beside,
            preview: false,
            preserveFocus: false
        });
        await vscode.commands.executeCommand('workbench.action.moveEditorToNewWindow');
        await sleep(300);

        const poppedEd = findVisibleEditorByPath(pairs[0].hint);
        hintColumn = (poppedEd && poppedEd.viewColumn !== srcColumn)
            ? poppedEd.viewColumn
            : vscode.ViewColumn.Two;

        for (let i = 1; i < pairs.length; i++) {
            const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(pairs[i].hint));
            await vscode.window.showTextDocument(doc, {
                viewColumn: hintColumn,
                preview: false,
                preserveFocus: true
            });
        }

        await vscode.window.showTextDocument(firstHintDoc, {
            viewColumn: hintColumn,
            preview: false,
            preserveFocus: true
        });
        const firstSrcDoc = await vscode.workspace.openTextDocument(vscode.Uri.file(pairs[0].src));
        const activeSrc = await vscode.window.showTextDocument(firstSrcDoc, {
            viewColumn: srcColumn,
            preview: false,
            preserveFocus: false
        });

        await sleep(60);
        syncScrollFrom(activeSrc);
        syncActiveLineHighlight(activeSrc);

        vscode.window.showInformationMessage(
            `HintSync: Opened ${pairs.length} paired files across 2 windows. Drag the hint window to your second monitor!`
        );
    } finally {
        switchingTab = false;
    }
}

async function scaffoldHints() {
    const root = getWorkspaceRoot(null);
    if (!root) {
        vscode.window.showErrorMessage('HintSync: Open a project folder first.');
        return false;
    }

    const chosen = await promptSourceDirIfMissing(root);
    if (chosen === null) return false;

    const { sourceDir, hintDir, ignorePatterns } = getSettings();
    const srcBase = resolveDir(root, sourceDir);
    const hintBase = resolveDir(root, hintDir);

    const ignoreSet = new Set(ignorePatterns.map((p) => p.toLowerCase()));
    const srcFiles = [];
    walkFiles(srcBase, srcBase, norm(hintBase), ignoreSet, srcFiles);

    if (srcFiles.length === 0) {
        vscode.window.showWarningMessage(`HintSync: No text/code files found in "${sourceDir || '.'}".`);
        return false;
    }

    let created = 0;
    let skipped = 0;

    for (const rel of srcFiles) {
        const dst = path.join(hintBase, rel);
        if (fs.existsSync(dst)) {
            skipped++;
            continue;
        }
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        fs.copyFileSync(path.join(srcBase, rel), dst);
        created++;
    }

    vscode.window.showInformationMessage(
        `HintSync: Mirrored ${created} file(s) into "${hintDir}" (${skipped} existing file(s) preserved).`
    );
    return true;
}

async function initWorkspaceFile() {
    const root = getWorkspaceRoot(null);
    if (!root) {
        vscode.window.showErrorMessage('HintSync: Open a project folder first.');
        return;
    }

    const chosen = await promptSourceDirIfMissing(root);
    if (chosen === null) return;

    const { sourceDir, hintDir } = getSettings();
    const projectName = path.basename(root);
    const wsPath = path.join(root, `${projectName}.code-workspace`);
    const topHintDir = hintDir.split('/')[0] || hintDir;

    const content = {
        folders: [
            {
                name: projectName,
                path: '.'
            }
        ],
        settings: {
            'hintSync.sourceDir': sourceDir || '.',
            'hintSync.hintDir': hintDir,
            'hintSync.autoOpenOnStart': true,
            'editor.minimap.enabled': false,
            'workbench.editor.enablePreview': false,
            'explorer.autoReveal': false,
            'files.exclude': {
                [topHintDir]: true
            },
            'search.exclude': {
                [topHintDir]: true
            }
        }
    };

    fs.writeFileSync(wsPath, JSON.stringify(content, null, 2) + '\n', 'utf8');
    vscode.window.showInformationMessage(
        `HintSync: Created ${projectName}.code-workspace! Open this file to launch directly in Dual-Window Mode.`
    );
}

async function quickSetup() {
    const root = getWorkspaceRoot(null);
    if (!root) {
        vscode.window.showErrorMessage('HintSync: Open a project folder first.');
        return;
    }

    const { hintDir, ignorePatterns } = getSettings();
    const ignoreSet = new Set(ignorePatterns.map((p) => p.toLowerCase()));
    ignoreSet.add(hintDir.split('/')[0].toLowerCase());

    const items = [];
    const entries = fs.readdirSync(root, { withFileTypes: true });
    for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        if (entry.name.startsWith('.') || ignoreSet.has(entry.name.toLowerCase())) continue;
        items.push({
            label: entry.name,
            description: `Use "${entry.name}/" as the source folder`,
            value: entry.name
        });
    }
    items.sort((a, b) => (a.value === 'src' ? -1 : b.value === 'src' ? 1 : a.value.localeCompare(b.value)));
    items.push({
        label: '. (Project Root)',
        description: 'Files are directly in the workspace root folder',
        value: '.'
    });

    const picked = await vscode.window.showQuickPick(items, {
        placeHolder: 'Step 1/1: Select the folder containing your source code'
    });
    if (!picked) return;

    await vscode.workspace
        .getConfiguration('hintSync')
        .update('sourceDir', picked.value, vscode.ConfigurationTarget.Workspace);

    const ok = await scaffoldHints();
    if (!ok) return;

    await initWorkspaceFile();
    await openAllSplitWindows();
}

function updateStatusBar() {
    if (statusBarToggle) {
        statusBarToggle.text = enabled ? '$(sync) HintSync: ON' : '$(sync-ignored) HintSync: OFF';
        statusBarToggle.tooltip = 'Click to toggle HintSync on/off';
    }
    if (statusBarOpenAll) {
        statusBarOpenAll.text = '$(split-horizontal) HintSync: 2 Windows';
        statusBarOpenAll.tooltip = 'Open all source files in Window 1 and all hint files in Window 2';
    }
}

function activate(context) {
    createHighlightDecoration();
    createHintColorDecorations();

    statusBarOpenAll = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 101);
    statusBarOpenAll.command = 'hintSync.openAll';
    statusBarOpenAll.show();

    statusBarToggle = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    statusBarToggle.command = 'hintSync.toggle';
    statusBarToggle.show();

    updateStatusBar();
    applyHintColorsToAllVisible();

    context.subscriptions.push(
        { dispose: () => { if (lineHighlight) lineHighlight.dispose(); disposeHintColorDecorations(); } },
        statusBarOpenAll,
        statusBarToggle,
        vscode.commands.registerCommand('hintSync.setup', quickSetup),
        vscode.commands.registerCommand('hintSync.openAll', openAllSplitWindows),
        vscode.commands.registerCommand('hintSync.scaffoldHints', scaffoldHints),
        vscode.commands.registerCommand('hintSync.initWorkspace', initWorkspaceFile),
        vscode.commands.registerCommand('hintSync.toggle', () => {
            enabled = !enabled;
            updateStatusBar();
            if (enabled && vscode.window.activeTextEditor) {
                syncPartnerTab(vscode.window.activeTextEditor);
            }
        }),
        vscode.workspace.onDidChangeConfiguration((e) => {
            if (e.affectsConfiguration('hintSync.highlightColor')) {
                createHighlightDecoration();
            }
            if (e.affectsConfiguration('hintSync.colorizeHints') || e.affectsConfiguration('hintSync.hintDir')) {
                applyHintColorsToAllVisible();
            }
        }),
        vscode.window.onDidChangeVisibleTextEditors(() => {
            applyHintColorsToAllVisible();
        }),
        vscode.workspace.onDidChangeTextDocument((e) => {
            for (const ed of vscode.window.visibleTextEditors) {
                if (ed.document === e.document) {
                    applyHintColors(ed);
                }
            }
        }),
        vscode.window.onDidChangeActiveTextEditor((ed) => {
            if (ed) applyHintColors(ed);
            syncPartnerTab(ed);
        }),
        vscode.window.onDidChangeTextEditorVisibleRanges((e) => {
            syncScrollFrom(e.textEditor);
        }),
        vscode.window.onDidChangeTextEditorSelection((e) => {
            syncActiveLineHighlight(e.textEditor);
        })
    );

    const { autoOpenOnStart } = getSettings();
    if (autoOpenOnStart) {
        setTimeout(() => {
            const existingSrc = findGroupByPredicate(isSourceFile, undefined);
            const existingHint = findGroupByPredicate(isHintFile, existingSrc);

            if (existingSrc && existingHint && existingSrc !== existingHint) {
                srcColumn = existingSrc;
                hintColumn = existingHint;
                if (vscode.window.activeTextEditor) {
                    syncPartnerTab(vscode.window.activeTextEditor);
                }
            } else {
                openAllSplitWindows();
            }
        }, 600);
    }
}

function deactivate() {
    clearTimeout(scrollTimer);
}

module.exports = { activate, deactivate };
