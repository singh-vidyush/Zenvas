import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { basicSetup } from "codemirror";
import { LanguageDescription } from "@codemirror/language";
import { languages } from "@codemirror/language-data";
import { EditorState, StateEffect } from "@codemirror/state";
import { EditorView } from "@codemirror/view";

type WorkspaceEntry = { path: string; kind: "file" | "directory" };
type WorkspaceSnapshot = { folderName: string; entries: WorkspaceEntry[] };
type ProgramRunResult = { stdout: string; stderr: string; exitCode: number; timedOut?: boolean; command: string };
type WorkspaceBridge = {
  getCurrentWorkspace: () => Promise<WorkspaceSnapshot | null>;
  selectWorkspaceFolder: () => Promise<WorkspaceSnapshot | null>;
  closeWorkspaceFolder: () => Promise<boolean>;
  readWorkspaceFile: (relativePath: string) => Promise<string>;
  readWorkspaceDocument: (relativePath: string) => Promise<string>;
  writeWorkspaceFile: (relativePath: string, contents: string) => Promise<boolean>;
  runWorkspaceFile: (relativePath: string) => Promise<ProgramRunResult>;
  createWorkspaceFile: (name: string) => Promise<WorkspaceSnapshot>;
};

const SUPPORTED_EXTENSIONS = new Set([
  "html", "htm", "css", "scss", "sass", "less", "js", "mjs", "cjs", "jsx", "ts", "tsx",
  "json", "md", "markdown", "txt", "py", "pyw", "c", "h", "cc", "cpp", "cxx", "hpp",
  "java", "go", "rs", "php", "sql", "yaml", "yml", "xml", "svg", "vue", "rb", "sh", "bash",
  "toml", "ini", "kt", "kts", "swift", "scala", "pl", "lua", "r", "ex", "exs", "erl", "hrl",
  "clj", "cljs", "cljc", "elm", "hs", "lhs", "ml", "mli", "fs", "fsx", "vb", "cs", "dart", "erl",
]);
const PREVIEW_EXTENSIONS = new Set(["pdf", "docx", "pptx"]);

function getBridge() {
  return (window as Window & { teachItDesktop?: WorkspaceBridge }).teachItDesktop;
}

function extensionOf(filePath: string) {
  return filePath.split(".").pop()?.toLowerCase() ?? "";
}

function isEditableFile(entry: WorkspaceEntry) {
  return entry.kind === "file" && SUPPORTED_EXTENSIONS.has(extensionOf(entry.path));
}

function isWorkspaceFile(entry: WorkspaceEntry) {
  return isEditableFile(entry) || (entry.kind === "file" && PREVIEW_EXTENSIONS.has(extensionOf(entry.path)));
}

function decodeBase64(value: string) {
  const binary = window.atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function languageFor(filePath: string) {
  return LanguageDescription.matchFilename(languages, filePath);
}

function resolveLocalPath(parentFile: string, reference: string) {
  if (/^(?:[a-z]+:|\/|#|data:)/i.test(reference)) return null;
  const parts = parentFile.split("/").slice(0, -1);
  for (const part of reference.split(/[?#]/, 1)[0].split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (parts.length === 0) return null;
      parts.pop();
    } else {
      parts.push(decodeURIComponent(part));
    }
  }
  return parts.join("/");
}

function escapeScript(source: string) {
  return source.replace(/<\/script/gi, "<\\/script");
}

function escapeStyle(source: string) {
  return source.replace(/<\/style/gi, "<\\/style");
}

function CodeEditor({ filePath, value, onChange, darkMode }: { filePath: string; value: string; onChange: (value: string) => void; darkMode: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const callback = useRef(onChange);
  callback.current = onChange;

  useEffect(() => {
    if (!host.current) return;
    const state = EditorState.create({
      doc: value,
      extensions: [
        basicSetup,
        EditorView.lineWrapping,
        EditorView.theme(darkMode ? {
          "&": { height: "100%", fontSize: "12px", color: "#e5e4eb", backgroundColor: "#1b1c22" },
          ".cm-scroller": { overflow: "auto", fontFamily: "SFMono-Regular, Menlo, Consolas, monospace" },
          ".cm-content": { minHeight: "100%", padding: "12px 0" },
          ".cm-gutters": { backgroundColor: "#202128", color: "#8d8f9a", borderRight: "1px solid #363741" },
          ".cm-activeLine": { backgroundColor: "#282a33" },
          ".cm-activeLineGutter": { backgroundColor: "#282a33" },
          ".cm-selectionBackground": { backgroundColor: "#454064 !important" },
          ".cm-cursor": { borderLeftColor: "#b7aaff" },
        } : {
          "&": { height: "100%", fontSize: "12px" },
          ".cm-scroller": { overflow: "auto", fontFamily: "SFMono-Regular, Menlo, Consolas, monospace" },
          ".cm-content": { minHeight: "100%", padding: "12px 0" },
        }, { dark: darkMode }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) callback.current(update.state.doc.toString());
        }),
      ],
    });
    const view = new EditorView({ state, parent: host.current });
    viewRef.current = view;
    view.focus();
    let cancelled = false;
    const description = languageFor(filePath);
    if (description) {
      void description.load().then((support) => {
        if (!cancelled) view.dispatch({ effects: StateEffect.appendConfig.of(support) });
      }).catch(() => {
        // Unsupported or failed language loading leaves the editor as plain text.
      });
    }
    return () => {
      cancelled = true;
      viewRef.current = null;
      view.destroy();
    };
  }, [filePath, darkMode]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || view.state.doc.toString() === value) return;
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } });
  }, [filePath, value]);

  return <div className="teachit-code-editor" ref={host} aria-label={`Code editor: ${filePath}`} />;
}

function DocumentPreview({ filePath, bytes }: { filePath: string; bytes: Uint8Array }) {
  const extension = extensionOf(filePath);
  const docxBody = useRef<HTMLDivElement>(null);
  const docxStyles = useRef<HTMLDivElement>(null);
  const pptBody = useRef<HTMLDivElement>(null);
  const pptInstance = useRef<{ prevSlide: () => void; nextSlide: () => void; destroy: () => void } | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [slideCount, setSlideCount] = useState(0);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let disposed = false;
    let objectUrl: string | null = null;
    let instance: { destroy: () => void } | null = null;
    setError("");
    setLoaded(false);
    setSlideCount(0);
    setPdfUrl(null);
    if (extension === "pdf") {
      const buffer = bytes.slice().buffer as ArrayBuffer;
      objectUrl = URL.createObjectURL(new Blob([buffer], { type: "application/pdf" }));
      setPdfUrl(objectUrl);
      setLoaded(true);
    } else if (extension === "docx") {
      void import("docx-preview").then(({ renderAsync }) => {
        if (disposed || !docxBody.current) return;
        return renderAsync(bytes, docxBody.current, docxStyles.current ?? undefined, {
          renderAltChunks: false,
          useBase64URL: true,
        });
      }).then(() => {
        if (!disposed) setLoaded(true);
      }).catch((cause: unknown) => {
        if (!disposed) setError(cause instanceof Error ? cause.message : "This DOCX file could not be previewed.");
      });
    } else if (extension === "pptx") {
      void import("@marcusok/ppt-preview").then(({ createPptPreview }) => {
        if (disposed || !pptBody.current) return;
        const preview = createPptPreview(pptBody.current, {
          source: bytes,
          slideWidth: 960,
          enableTextSelection: true,
          useGoogleFonts: false,
          renderOptions: {
            workerTimeoutMs: 30_000,
            resourceLimits: {
              maxArchiveEntryBytes: 50 * 1024 * 1024,
              maxTotalInflatedBytes: 200 * 1024 * 1024,
              maxArchiveEntries: 20_000,
            },
          },
          onRendered: ({ slideCount: count }) => {
            if (!disposed) { setSlideCount(count); setLoaded(true); }
          },
          onError: (problem) => {
            if (!disposed) setError(problem.message || "This PowerPoint file could not be previewed.");
          },
        });
        instance = preview;
        pptInstance.current = preview;
      }).catch((cause: unknown) => {
        if (!disposed) setError(cause instanceof Error ? cause.message : "This PowerPoint file could not be previewed.");
      });
    }
    return () => {
      disposed = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      instance?.destroy();
      if (pptInstance.current === instance) pptInstance.current = null;
    };
  }, [bytes, extension, filePath]);

  return (
    <section className={`teachit-document-preview teachit-document-preview--${extension}`} aria-label={`${extension.toUpperCase()} preview`}>
      {extension === "pptx" && (
        <div className="teachit-document-toolbar">
          <span>{loaded ? `${slideCount} slides` : error || "Loading presentation…"}</span>
          <div>
            <button type="button" disabled={!loaded} onClick={() => pptInstance.current?.prevSlide()}>Previous</button>
            <button type="button" disabled={!loaded} onClick={() => pptInstance.current?.nextSlide()}>Next</button>
          </div>
        </div>
      )}
      {extension === "pdf" && pdfUrl && <iframe title={`PDF preview: ${filePath}`} src={pdfUrl} />}
      {extension === "docx" && <div className="teachit-docx-scroll"><div className="teachit-docx-styles" ref={docxStyles} /><div className="teachit-docx-body" ref={docxBody} /></div>}
      {extension === "pptx" && <div className="teachit-pptx-scroll" ref={pptBody} />}
      {!loaded && !error && extension !== "pdf" && <div className="teachit-document-status">Preparing preview…</div>}
      {error && <div className="teachit-document-status is-error" role="alert">{error}</div>}
    </section>
  );
}

export function CodeWorkspace({
  width,
  onWidthChange,
  onClose,
  darkMode = false,
}: {
  width: number;
  onWidthChange: (width: number) => void;
  onClose: () => void;
  darkMode?: boolean;
}) {
  const [workspace, setWorkspace] = useState<WorkspaceSnapshot | null>(null);
  const [collapsedFolders, setCollapsedFolders] = useState<Set<string>>(new Set());
  const [fileContents, setFileContents] = useState<Record<string, string>>({});
  const fileContentsRef = useRef<Record<string, string>>({});
  const [activeFile, setActiveFile] = useState<string | null>(null);
  const [activeDocument, setActiveDocument] = useState<{ path: string; bytes: Uint8Array } | null>(null);
  const [previewDocument, setPreviewDocument] = useState("");
  const [outputMode, setOutputMode] = useState<"preview" | "run">("preview");
  const [filesVisible, setFilesVisible] = useState(true);
  const [previewVisible, setPreviewVisible] = useState(true);
  const [focusMode, setFocusMode] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [runResult, setRunResult] = useState<ProgramRunResult | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [fileTreeWidth, setFileTreeWidth] = useState(190);
  const [showNewFile, setShowNewFile] = useState(false);
  const [newFileName, setNewFileName] = useState("");
  const [newFileError, setNewFileError] = useState("");
  const [message, setMessage] = useState("");
  const [saveState, setSaveState] = useState<"saved" | "saving" | "unsaved">("saved");
  const saveTimer = useRef<number | null>(null);
  const pendingSave = useRef<{ path: string; content: string } | null>(null);
  const saveQueue = useRef<Promise<unknown>>(Promise.resolve());
  const saveSequence = useRef(0);
  const resizing = useRef<{ startX: number; startWidth: number } | null>(null);
  const treeResizing = useRef<{ startX: number; startWidth: number } | null>(null);
  const newFileInput = useRef<HTMLInputElement>(null);
  const bridge = getBridge();
  const fileOpenRequest = useRef(0);

  const updateContents = useCallback((next: Record<string, string>) => {
    fileContentsRef.current = next;
    setFileContents(next);
  }, []);

  useEffect(() => {
    if (showNewFile) newFileInput.current?.focus();
  }, [showNewFile]);

  const openFile = useCallback(async (filePath: string) => {
    const requestId = ++fileOpenRequest.current;
    setMessage("");
    setActiveFile(filePath);
    setActiveDocument(null);
    const extension = extensionOf(filePath);
    if (PREVIEW_EXTENSIONS.has(extension)) {
      if (!bridge) return;
      try {
        const bytes = decodeBase64(await bridge.readWorkspaceDocument(filePath));
        if (requestId === fileOpenRequest.current) setActiveDocument({ path: filePath, bytes });
      } catch (error) {
        if (requestId === fileOpenRequest.current) setMessage(error instanceof Error ? error.message : "Could not read that document.");
      }
      return;
    }
    if (fileContentsRef.current[filePath] !== undefined) return;
    if (!bridge) return;
    try {
      const content = await bridge.readWorkspaceFile(filePath);
      if (requestId === fileOpenRequest.current) updateContents({ ...fileContentsRef.current, [filePath]: content });
    } catch (error) {
      if (requestId === fileOpenRequest.current) setMessage(error instanceof Error ? error.message : "Could not read that file.");
    }
  }, [bridge, updateContents]);

  const openSnapshot = useCallback(async (snapshot: WorkspaceSnapshot) => {
    setWorkspace(snapshot);
    setCollapsedFolders(new Set(snapshot.entries.filter((entry) => entry.kind === "directory").map((entry) => entry.path)));
    updateContents({});
    setMessage("");
    const files = snapshot.entries.filter(isWorkspaceFile);
    const sourceFiles = files.filter(isEditableFile);
    const start = sourceFiles.find((entry) => entry.path.toLowerCase() === "index.html") ??
      sourceFiles.find((entry) => ["html", "htm"].includes(extensionOf(entry.path))) ?? sourceFiles[0] ?? files[0];
    setActiveFile(null);
    setActiveDocument(null);
    if (start) await openFile(start.path);
  }, [openFile, updateContents]);

  useEffect(() => {
    if (!bridge) {
      setMessage("File access is available in the Zenvas desktop app.");
      return;
    }
    void bridge.getCurrentWorkspace().then((snapshot) => {
      if (snapshot) return openSnapshot(snapshot);
      return undefined;
    }).catch((error: unknown) => {
      setMessage(error instanceof Error ? error.message : "Could not open your project folder.");
    });
    return () => {
      if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
      const pending = pendingSave.current;
      if (pending && bridge) void bridge.writeWorkspaceFile(pending.path, pending.content);
    };
  }, [bridge, openSnapshot]);

  const saveFile = useCallback(async (filePath: string, content: string): Promise<boolean> => {
    if (!bridge) return false;
    const sequence = ++saveSequence.current;
    setSaveState("saving");
    try {
      const write = saveQueue.current.catch(() => undefined).then(() => bridge.writeWorkspaceFile(filePath, content));
      saveQueue.current = write;
      await write;
      if (sequence === saveSequence.current) {
        setSaveState("saved");
        setMessage("");
      }
      return true;
    } catch (error) {
      if (sequence === saveSequence.current) {
        setSaveState("unsaved");
        setMessage(error instanceof Error ? error.message : "Could not save that file.");
      }
      return false;
    }
  }, [bridge]);

  const flushPendingSave = async () => {
    if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    saveTimer.current = null;
    const pending = pendingSave.current;
    if (!pending) return true;
    const saved = await saveFile(pending.path, pending.content);
    if (saved && pendingSave.current === pending) pendingSave.current = null;
    return saved;
  };

  const onEditorChange = (filePath: string, content: string) => {
    // Invalidate older save completions so they cannot mark newer edits as saved.
    saveSequence.current += 1;
    updateContents({ ...fileContentsRef.current, [filePath]: content });
    setSaveState("unsaved");
    pendingSave.current = { path: filePath, content };
    if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      saveTimer.current = null;
      const pending = pendingSave.current;
      if (!pending || pending.path !== filePath || pending.content !== content) return;
      void saveFile(filePath, content).then((saved) => {
        if (saved && pendingSave.current === pending) pendingSave.current = null;
      });
    }, 700);
  };

  const selectFolder = async () => {
    if (!bridge) return;
    if (!(await flushPendingSave())) return;
    setMessage("");
    try {
      const snapshot = await bridge.selectWorkspaceFolder();
      if (snapshot) await openSnapshot(snapshot);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not open that folder.");
    }
  };

  const closeFolder = async () => {
    if (!bridge) return;
    if (!(await flushPendingSave())) return;
    await bridge.closeWorkspaceFolder();
    setWorkspace(null);
    setCollapsedFolders(new Set());
    setActiveFile(null);
    setActiveDocument(null);
    fileOpenRequest.current += 1;
    updateContents({});
    setPreviewDocument("");
    setRunResult(null);
    setOutputMode("preview");
    setMessage("");
  };

  const createFile = async () => {
    if (!bridge || !workspace) {
      setMessage("Choose a project folder before creating files.");
      return;
    }
    const name = newFileName.trim();
    if (!name) {
      setNewFileError("Enter a file name, including its extension.");
      newFileInput.current?.focus();
      return;
    }
    try {
      const snapshot = await bridge.createWorkspaceFile(name);
      setWorkspace(snapshot);
      updateContents({ ...fileContentsRef.current, [name]: "" });
      setActiveFile(name);
      setActiveDocument(null);
      setShowNewFile(false);
      setNewFileName("");
      setNewFileError("");
      setMessage("");
    } catch (error) {
      setNewFileError(error instanceof Error ? error.message : "Could not create that file.");
    }
  };

  const runPreview = async () => {
    if (!workspace || !bridge) {
      setMessage("Choose a project folder first.");
      return;
    }
    const editable = workspace.entries.filter(isEditableFile);
    const htmlPath = activeFile && ["html", "htm"].includes(extensionOf(activeFile))
      ? activeFile
      : editable.find((entry) => entry.path.toLowerCase() === "index.html")?.path ??
        editable.find((entry) => ["html", "htm"].includes(extensionOf(entry.path)))?.path;
    if (!htmlPath) {
      setMessage("Create an HTML file to preview this project.");
      return;
    }
    setMessage("");
    setOutputMode("preview");
    try {
      const loaded = { ...fileContentsRef.current };
      const getFile = async (filePath: string) => {
        if (loaded[filePath] !== undefined) return loaded[filePath];
        loaded[filePath] = await bridge.readWorkspaceFile(filePath);
        return loaded[filePath];
      };
      let htmlSource = await getFile(htmlPath);
      const linkPattern = /<link\b[^>]*>/gi;
      const links = [...htmlSource.matchAll(linkPattern)];
      for (const match of links) {
        const tag = match[0];
        if (!/rel\s*=\s*["']?stylesheet/i.test(tag)) continue;
        const reference = tag.match(/href\s*=\s*["']([^"']+)["']/i)?.[1];
        const relative = reference && resolveLocalPath(htmlPath, reference);
        if (!relative) continue;
        try {
          const stylesheet = await getFile(relative);
          htmlSource = htmlSource.replace(tag, `<style>${escapeStyle(stylesheet)}</style>`);
        } catch {
          // Keep unresolved links in the preview so the browser can report them.
        }
      }
      const scriptPattern = /<script\b([^>]*?)src\s*=\s*(["'])([^"']+)\2([^>]*)>\s*<\/script\s*>/gi;
      const scripts = [...htmlSource.matchAll(scriptPattern)];
      for (const match of scripts) {
        const tag = match[0];
        const relative = resolveLocalPath(htmlPath, match[3]);
        if (!relative) continue;
        try {
          const script = await getFile(relative);
          const moduleType = /type\s*=\s*["']module["']/i.test(match[1] + match[4]) ? " type=\"module\"" : "";
          htmlSource = htmlSource.replace(tag, `<script${moduleType}>${escapeScript(script)}</script>`);
        } catch {
          // Keep unresolved scripts in the preview for a useful browser error.
        }
      }
      const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline' data:; script-src 'unsafe-inline'; font-src data:;">`;
      if (/<head\b[^>]*>/i.test(htmlSource)) htmlSource = htmlSource.replace(/<head\b[^>]*>/i, (head) => `${head}${csp}`);
      else htmlSource = `<!doctype html><html><head>${csp}</head><body>${htmlSource}</body></html>`;
      setPreviewDocument(htmlSource);
      updateContents(loaded);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load the project preview.");
    }
  };

  const runFile = async () => {
    if (!workspace || !bridge || !activeFile) {
      setMessage("Choose a source file before running it.");
      return;
    }
    setMessage("");
    setRunResult(null);
    setOutputMode("run");
    setIsRunning(true);
    try {
      if (!(await flushPendingSave())) return;
      const result = await bridge.runWorkspaceFile(activeFile);
      setRunResult(result);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Zenvas could not run this file.");
    } finally {
      setIsRunning(false);
    }
  };

  const onResizeDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    resizing.current = { startX: event.clientX, startWidth: width };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onResizeMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!resizing.current) return;
    onWidthChange(Math.max(350, Math.min(760, resizing.current.startWidth + resizing.current.startX - event.clientX)));
  };
  const onResizeUp = () => { resizing.current = null; };
  const onTreeResizeDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    treeResizing.current = { startX: event.clientX, startWidth: fileTreeWidth };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onTreeResizeMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!treeResizing.current) return;
    setFileTreeWidth(Math.max(130, Math.min(340, treeResizing.current.startWidth + event.clientX - treeResizing.current.startX)));
  };
  const onTreeResizeUp = () => { treeResizing.current = null; };

  const visibleEntries = useMemo(() => {
    const entries = workspace?.entries.filter((entry) => entry.kind === "directory" || isWorkspaceFile(entry)) ?? [];
    return entries.filter((entry) => {
      const parts = entry.path.split("/");
      for (let index = 1; index < parts.length; index += 1) {
        if (collapsedFolders.has(parts.slice(0, index).join("/"))) return false;
      }
      return true;
    });
  }, [workspace, collapsedFolders]);
  const activeLanguage = activeFile ? languageFor(activeFile)?.name ?? "Plain text" : "";
  const showFiles = filesVisible && !focusMode;
  const showPreview = previewVisible && !focusMode;
  const activeContent = activeFile ? fileContents[activeFile] ?? "" : "";
  const runOutput = runResult ? [
    `$ ${runResult.command}`,
    runResult.stdout.trimEnd(),
    runResult.stderr.trimEnd() ? `stderr:\n${runResult.stderr.trimEnd()}` : "",
    runResult.timedOut ? "Stopped after 30 seconds." : `Process exited with code ${runResult.exitCode}.`,
  ].filter(Boolean).join("\n\n") : "";

  const toggleFolder = (folderPath: string) => {
    setCollapsedFolders((current) => {
      const next = new Set(current);
      if (next.has(folderPath)) next.delete(folderPath);
      else next.add(folderPath);
      return next;
    });
  };

  return (
    <aside className={`teachit-code-panel${darkMode ? " is-dark" : ""}${focusMode ? " is-focused" : ""}`} style={{ width }} aria-label="Code workspace">
      <div className="teachit-code-resize" role="separator" aria-label="Resize code panel" onPointerDown={onResizeDown} onPointerMove={onResizeMove} onPointerUp={onResizeUp} onPointerCancel={onResizeUp} />
      <header className="teachit-code-header" onKeyDown={(event) => { if (event.key === "Escape") setActionsOpen(false); }}>
        <div className="teachit-code-heading"><strong>Code workspace</strong><span>{workspace?.folderName ?? "No folder open"}</span></div>
        <div className="teachit-code-header-controls">
          <div className="teachit-code-menu-anchor">
            <button
              type="button"
              className="teachit-code-menu-toggle"
              aria-label="Workspace actions"
              aria-haspopup="menu"
              aria-expanded={actionsOpen}
              aria-controls="teachit-code-actions-menu"
              title="Workspace actions"
              onClick={() => setActionsOpen((open) => !open)}
            ><span aria-hidden="true">☰</span></button>
            <div id="teachit-code-actions-menu" className={`teachit-code-menu${actionsOpen ? " is-open" : ""}`} role="menu" aria-label="Code workspace actions" aria-hidden={!actionsOpen}>
              <button type="button" role="menuitem" onClick={() => { setActionsOpen(false); void selectFolder(); }}>{workspace ? "Open folder…" : "Choose folder…"}</button>
              <button type="button" role="menuitem" disabled={!workspace} onClick={() => { setActionsOpen(false); void closeFolder(); }}>Close folder</button>
              <div className="teachit-code-menu-divider" />
              <button type="button" role="menuitem" disabled={!workspace} onClick={() => { setActionsOpen(false); setMessage(""); setNewFileError(""); setNewFileName(""); setShowNewFile(true); }}>New file…</button>
              <button type="button" role="menuitem" disabled={!workspace || !activeFile || Boolean(activeDocument) || isRunning} onClick={() => { setActionsOpen(false); void runFile(); }}>{isRunning ? "Running…" : "Run file"}</button>
              <button type="button" role="menuitem" disabled={!workspace || Boolean(activeDocument) || isRunning} onClick={() => { setActionsOpen(false); void runPreview(); }}>Preview</button>
              <div className="teachit-code-menu-divider" />
              <button type="button" role="menuitemcheckbox" aria-checked={showFiles} onClick={() => { setActionsOpen(false); if (focusMode) { setFocusMode(false); setFilesVisible(true); } else setFilesVisible((visible) => !visible); }}>{showFiles ? "Hide file list" : "Show file list"}</button>
              {!activeDocument && <button type="button" role="menuitemcheckbox" aria-checked={showPreview} onClick={() => { setActionsOpen(false); if (focusMode) { setFocusMode(false); setPreviewVisible(true); } else setPreviewVisible((visible) => !visible); }}>{showPreview ? "Hide preview/output" : "Show preview/output"}</button>}
              <button type="button" role="menuitemcheckbox" aria-checked={focusMode} onClick={() => { setActionsOpen(false); setFocusMode((focused) => !focused); }}>{focusMode ? "Exit focus mode" : "Focus code"}</button>
            </div>
          </div>
          <button type="button" className="teachit-code-close" aria-label="Close code workspace" title="Close code workspace" onClick={onClose}>×</button>
        </div>
      </header>
      <div className={`teachit-code-layout${showFiles ? "" : " is-files-hidden"}`} style={{ gridTemplateColumns: showFiles ? `${fileTreeWidth}px 6px minmax(0, 1fr)` : "minmax(0, 1fr)" }}>
        <nav className="teachit-code-files" aria-label="Project files">
          <div className="teachit-code-section-title"><span>FILES</span><button type="button" aria-label="Hide file list" title="Hide file list" onClick={() => setFilesVisible(false)}>×</button></div>
          {!workspace && <p className="teachit-code-empty">Choose a folder to open your project.</p>}
          {workspace && visibleEntries.map((entry) => entry.kind === "directory" ? (
            <button type="button" className="teachit-code-folder" key={entry.path} title={entry.path} aria-expanded={!collapsedFolders.has(entry.path)} onClick={() => toggleFolder(entry.path)} style={{ paddingLeft: 6 + (entry.path.split("/").length - 1) * 10 }}><span>{collapsedFolders.has(entry.path) ? "▸" : "▾"}</span><span>{entry.path.split("/").pop()}</span></button>
          ) : (
            <button
              type="button"
              key={entry.path}
              className={`teachit-code-file${activeFile === entry.path ? " is-active" : ""}`}
              title={entry.path}
              style={{ paddingLeft: 6 + (entry.path.split("/").length - 1) * 10 }}
              onClick={() => void openFile(entry.path)}
            ><span>{entry.path.split("/").pop()}</span></button>
          ))}
        </nav>
        <div
          className="teachit-code-tree-resize"
          role="separator"
          aria-label="Resize project files column"
          aria-orientation="vertical"
          aria-valuemin={130}
          aria-valuemax={340}
          aria-valuenow={fileTreeWidth}
          tabIndex={0}
          title="Drag to resize project files"
          onPointerDown={onTreeResizeDown}
          onPointerMove={onTreeResizeMove}
          onPointerUp={onTreeResizeUp}
          onPointerCancel={onTreeResizeUp}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
              event.preventDefault();
              setFileTreeWidth((current) => Math.max(130, Math.min(340, current + (event.key === "ArrowRight" ? 10 : -10))));
            }
          }}
        />
        <div className={`teachit-code-main${activeDocument ? " is-document" : ""}${showPreview ? "" : " is-preview-hidden"}`}>
          {activeDocument && activeDocument.path === activeFile ? (
            <DocumentPreview key={activeDocument.path} filePath={activeDocument.path} bytes={activeDocument.bytes} />
          ) : (
            <>
              <div className="teachit-code-editor-area">
                {activeFile ? (
                  <>
                    <div className="teachit-code-tab"><span>{activeFile}</span><span>{activeLanguage} · {saveState === "saved" ? "Saved" : saveState === "saving" ? "Saving…" : "Unsaved"}</span></div>
                    <CodeEditor key={activeFile} filePath={activeFile} value={activeContent} darkMode={darkMode} onChange={(content) => onEditorChange(activeFile, content)} />
                  </>
                ) : (
                  <div className="teachit-code-empty teachit-code-no-file">{workspace ? "Choose a code file or create one." : "Open a project folder to begin."}</div>
                )}
              </div>
              {showPreview && <section className="teachit-code-preview" aria-label="Live code preview">
                <div className="teachit-code-preview-title"><strong>{outputMode === "run" ? "Output" : "Preview"}</strong><span>{outputMode === "run" && runResult ? `Exit code ${runResult.exitCode}` : "HTML · CSS · JavaScript"}</span><button type="button" aria-label="Close preview pane" title="Close preview pane" onClick={() => setPreviewVisible(false)}>×</button></div>
                {outputMode === "run" ? (
                  <pre className="teachit-code-output" aria-live="polite">{isRunning ? "Running file…" : runOutput || "Run a source file to see its output."}</pre>
                ) : previewDocument ? <iframe title="Project preview" sandbox="allow-scripts" srcDoc={previewDocument} /> : <div className="teachit-code-empty">Choose an HTML file and select Preview.</div>}
              </section>}
            </>
          )}
        </div>
      </div>
      {showNewFile && (
        <div className="teachit-code-new-file-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) { setShowNewFile(false); setNewFileError(""); } }}>
          <form className="teachit-code-new-file-dialog" onSubmit={(event) => { event.preventDefault(); void createFile(); }}>
            <strong>Create a new file</strong>
            <label htmlFor="teachit-new-file-name">File name</label>
            <input
              id="teachit-new-file-name"
              ref={newFileInput}
              value={newFileName}
              onChange={(event) => setNewFileName(event.target.value)}
              onKeyDown={(event) => { if (event.key === "Escape") setShowNewFile(false); }}
              placeholder="main.py"
              autoComplete="off"
              spellCheck={false}
            />
            <span className="teachit-code-new-file-hint">Creates this file in the project root. Include an extension such as .py, .js, or .cpp.</span>
            {newFileError && <span className="teachit-code-new-file-error" role="alert">{newFileError}</span>}
            <div className="teachit-code-new-file-actions">
              <button type="button" onClick={() => { setShowNewFile(false); setNewFileError(""); setMessage(""); }}>Cancel</button>
              <button type="submit">Create file</button>
            </div>
          </form>
        </div>
      )}
      {message && <div className="teachit-code-message" role="status">{message}</div>}
    </aside>
  );
}
