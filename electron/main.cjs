const { app, BrowserWindow, desktopCapturer, dialog, ipcMain, net, protocol, session } = require("electron");
const { spawn } = require("node:child_process");
const os = require("node:os");
const { once } = require("node:events");
const fsSync = require("node:fs");
const fs = require("node:fs/promises");
const { createWriteStream } = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

app.setName("Zenvas");

const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) app.quit();

// Keep the existing app-data folder name so users retain their saved canvases.
const appDataRoot = app.getPath("appData");
const legacyDataPath = path.join(appDataRoot, "excalidraw-whiteboard");
const teachItDataPath = path.join(appDataRoot, "TeachIt");
if (!fsSync.existsSync(teachItDataPath) && fsSync.existsSync(legacyDataPath)) {
  fsSync.renameSync(legacyDataPath, teachItDataPath);
}
app.setPath("userData", teachItDataPath);

protocol.registerSchemesAsPrivileged([
  {
    scheme: "whiteboard",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);

const appRoot = path.resolve(app.getAppPath(), "dist");
let mainWindow;
let windowReady = false;
let recordingWriter;
let recordingPath;
let selectedWorkspacePath;

const WORKSPACE_SETTINGS = path.join(app.getPath("userData"), "ide-workspace.json");
const MAX_WORKSPACE_FILE_BYTES = 2 * 1024 * 1024;
const MAX_DOCUMENT_PREVIEW_BYTES = 50 * 1024 * 1024;
const IGNORED_WORKSPACE_ENTRIES = new Set([".git", "node_modules", ".DS_Store"]);
const MAX_PROGRAM_RUNTIME_MS = 30_000;
const MAX_PROGRAM_OUTPUT_CHARS = 100_000;
const MAX_PDF_HTML_BYTES = 50 * 1024 * 1024;

function runtimeEnvironment(root) {
  const searchPath = [
    ...(process.env.PATH ?? "").split(path.delimiter),
    path.join(root, "node_modules", ".bin"),
    ...(process.platform === "darwin" ? ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"] : []),
  ].filter(Boolean);
  return {
    ...process.env,
    PATH: [...new Set(searchPath)].join(path.delimiter),
    CI: "1",
  };
}

async function findExecutable(candidates, env) {
  const searchPath = (env.PATH ?? "").split(path.delimiter);
  for (const candidate of candidates) {
    for (const directory of searchPath) {
      const names = process.platform === "win32" && !path.extname(candidate)
        ? [`${candidate}.exe`, candidate]
        : [candidate];
      for (const name of names) {
        const target = path.join(directory, name);
        try {
          await fs.access(target, process.platform === "win32" ? undefined : require("node:fs").constants.X_OK);
          return target;
        } catch {
          // Keep checking the remaining common runtime locations.
        }
      }
    }
  }
  return null;
}

function runProcess(command, args, { cwd, env, timeoutMs = MAX_PROGRAM_RUNTIME_MS }) {
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;
    let forceKillTimer;
    const child = spawn(command, args, {
      cwd,
      env,
      shell: false,
      detached: process.platform !== "win32",
      stdio: ["ignore", "pipe", "pipe"],
    });
    const append = (current, chunk) => `${current}${chunk.toString("utf8")}`.slice(-MAX_PROGRAM_OUTPUT_CHARS);
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (forceKillTimer) clearTimeout(forceKillTimer);
      resolve({ stdout, stderr, ...result, timedOut });
    };
    const timer = setTimeout(() => {
      timedOut = true;
      try {
        if (child.pid && process.platform !== "win32") process.kill(-child.pid, "SIGTERM");
        else child.kill("SIGTERM");
      } catch {
        child.kill("SIGTERM");
      }
      forceKillTimer = setTimeout(() => {
        try {
          if (child.pid && process.platform !== "win32") process.kill(-child.pid, "SIGKILL");
          else child.kill("SIGKILL");
        } catch {
          child.kill("SIGKILL");
        }
      }, 1_000);
      forceKillTimer.unref();
    }, timeoutMs);
    child.stdout.on("data", (chunk) => { stdout = append(stdout, chunk); });
    child.stderr.on("data", (chunk) => { stderr = append(stderr, chunk); });
    child.once("error", (error) => finish({ exitCode: -1, stderr: `${stderr}${error.message}` }));
    child.once("close", (exitCode, signal) => finish({ exitCode: exitCode ?? -1, signal }));
  });
}

async function runWorkspaceProgram(root, relativePath) {
  const extension = path.extname(relativePath).slice(1).toLowerCase();
  const target = resolveWorkspacePath(root, relativePath);
  const stats = await fs.lstat(target);
  if (!stats.isFile() || stats.isSymbolicLink() || stats.size > MAX_WORKSPACE_FILE_BYTES) {
    throw new Error("Zenvas can run regular source files up to 2 MB from the selected project folder.");
  }
  const realTarget = await fs.realpath(target);
  const relative = path.relative(root, realTarget);
  if (!relative || relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error("That source file is outside the selected project folder.");
  }

  const env = runtimeEnvironment(root);
  const fileName = path.relative(root, target);
  const sourceDirectory = path.dirname(target);
  let candidates;
  let args;
  let displayCommand;
  let tempDirectory;

  if (["py", "pyw"].includes(extension)) {
    candidates = ["python3", "python"];
    args = [target];
    displayCommand = `python3 ${fileName}`;
  } else if (["js", "mjs", "cjs"].includes(extension)) {
    candidates = ["node"];
    args = [target];
    displayCommand = `node ${fileName}`;
  } else if (["java"].includes(extension)) {
    candidates = ["java"];
    args = [target];
    displayCommand = `java ${fileName}`;
  } else if (extension === "c") {
    candidates = ["clang", "gcc"];
    displayCommand = `clang -std=c17 ${fileName} && run`;
    tempDirectory = await fs.mkdtemp(path.join(os.tmpdir(), "teachit-run-"));
    args = ["-std=c17", target, "-o", path.join(tempDirectory, process.platform === "win32" ? "program.exe" : "program")];
  } else if (["cc", "cpp", "cxx"].includes(extension)) {
    candidates = ["clang++", "g++"];
    displayCommand = `clang++ -std=c++17 ${fileName} && run`;
    tempDirectory = await fs.mkdtemp(path.join(os.tmpdir(), "teachit-run-"));
    args = ["-std=c++17", target, "-o", path.join(tempDirectory, process.platform === "win32" ? "program.exe" : "program")];
  } else if (extension === "rs") {
    candidates = ["rustc"];
    displayCommand = `rustc ${fileName} && run`;
    tempDirectory = await fs.mkdtemp(path.join(os.tmpdir(), "teachit-run-"));
    args = [target, "-o", path.join(tempDirectory, process.platform === "win32" ? "program.exe" : "program")];
  } else if (extension === "rb") {
    candidates = ["ruby"];
    args = [target];
    displayCommand = `ruby ${fileName}`;
  } else if (extension === "swift") {
    candidates = ["swift"];
    args = [target];
    displayCommand = `swift ${fileName}`;
  } else if (extension === "go") {
    candidates = ["go"];
    args = ["run", target];
    displayCommand = `go run ${fileName}`;
  } else if (extension === "php") {
    candidates = ["php"];
    args = [target];
    displayCommand = `php ${fileName}`;
  } else if (["ts", "tsx", "jsx"].includes(extension)) {
    candidates = ["tsx"];
    args = [target];
    displayCommand = `tsx ${fileName}`;
  } else {
    throw new Error(`Zenvas can edit .${extension || "unknown"} files, but does not have a run command for that language yet.`);
  }

  try {
    const command = await findExecutable(candidates, env);
    if (!command) {
      const expected = candidates.join(" or ");
      throw new Error(`Cannot run ${fileName}: install ${expected} and make it available on PATH, then restart Zenvas.`);
    }
    if (tempDirectory) {
      const compiled = await runProcess(command, args, { cwd: sourceDirectory, env });
      if (compiled.exitCode !== 0 || compiled.timedOut) {
        return { ...compiled, command: displayCommand };
      }
      const executable = path.join(tempDirectory, process.platform === "win32" ? "program.exe" : "program");
      const executed = await runProcess(executable, [], { cwd: root, env });
      return {
        ...executed,
        stdout: `${compiled.stdout}${executed.stdout}`,
        stderr: `${compiled.stderr}${executed.stderr}`,
        command: displayCommand,
      };
    }
    return { ...await runProcess(command, args, { cwd: root, env }), command: displayCommand };
  } finally {
    if (tempDirectory) await fs.rm(tempDirectory, { recursive: true, force: true });
  }
}

async function getWorkspaceRoot() {
  if (!selectedWorkspacePath) {
    try {
      const settings = JSON.parse(await fs.readFile(WORKSPACE_SETTINGS, "utf8"));
      if (typeof settings.path === "string") selectedWorkspacePath = settings.path;
    } catch {
      return null;
    }
  }
  if (!selectedWorkspacePath) return null;
  try {
    const root = await fs.realpath(selectedWorkspacePath);
    if (!(await fs.stat(root)).isDirectory()) return null;
    selectedWorkspacePath = root;
    return root;
  } catch {
    return null;
  }
}

function resolveWorkspacePath(root, relativePath) {
  if (typeof relativePath !== "string" || !relativePath || path.isAbsolute(relativePath)) {
    throw new Error("Choose a file inside the selected project folder.");
  }
  const normalized = relativePath.replace(/\\/g, "/");
  if (normalized.split("/").some((part) => !part || part === "." || part === "..")) {
    throw new Error("That file path is not allowed.");
  }
  const target = path.resolve(root, ...normalized.split("/"));
  const relative = path.relative(root, target);
  if (!relative || relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error("That file path is outside the selected project folder.");
  }
  return target;
}

async function getWorkspaceSnapshot(root) {
  const entries = [];
  async function walk(directory, depth) {
    if (depth > 5 || entries.length >= 600) return;
    const children = await fs.readdir(directory, { withFileTypes: true });
    children.sort((left, right) => left.name.localeCompare(right.name, undefined, { numeric: true }));
    for (const child of children) {
      if (child.name.startsWith(".") || IGNORED_WORKSPACE_ENTRIES.has(child.name) || entries.length >= 600) continue;
      const fullPath = path.join(directory, child.name);
      const relativePath = path.relative(root, fullPath).split(path.sep).join("/");
      if (child.isDirectory()) {
        entries.push({ path: relativePath, kind: "directory" });
        await walk(fullPath, depth + 1);
      } else if (child.isFile()) {
        entries.push({ path: relativePath, kind: "file" });
      }
    }
  }
  await walk(root, 0);
  return { folderName: path.basename(root), entries };
}

async function readWorkspaceFile(root, relativePath) {
  const target = resolveWorkspacePath(root, relativePath);
  const stats = await fs.lstat(target);
  if (!stats.isFile() || stats.size > MAX_WORKSPACE_FILE_BYTES) throw new Error("Zenvas can edit text files up to 2 MB.");
  const realTarget = await fs.realpath(target);
  const relative = path.relative(root, realTarget);
  if (!relative || relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) throw new Error("That file is outside the selected project folder.");
  return fs.readFile(realTarget, "utf8");
}

async function readWorkspaceDocument(root, relativePath) {
  const target = resolveWorkspacePath(root, relativePath);
  const stats = await fs.lstat(target);
  if (!stats.isFile() || stats.isSymbolicLink() || stats.size > MAX_DOCUMENT_PREVIEW_BYTES) {
    throw new Error("Zenvas can preview regular PDF and Office files up to 50 MB.");
  }
  const realTarget = await fs.realpath(target);
  const relative = path.relative(root, realTarget);
  if (!relative || relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error("That document is outside the selected project folder.");
  }
  return (await fs.readFile(realTarget)).toString("base64");
}

ipcMain.handle("teachit:workspace-current", async (event) => {
  if (!isMainWindow(event.sender)) return null;
  const root = await getWorkspaceRoot();
  if (!root) return null;
  return getWorkspaceSnapshot(root);
});

ipcMain.handle("teachit:workspace-close", async (event) => {
  if (!isMainWindow(event.sender)) return false;
  selectedWorkspacePath = undefined;
  await fs.rm(WORKSPACE_SETTINGS, { force: true });
  return true;
});

ipcMain.handle("teachit:workspace-select", async (event) => {
  if (!isMainWindow(event.sender)) return null;
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "Choose a Zenvas code project folder",
    properties: ["openDirectory", "createDirectory"],
  });
  if (result.canceled || !result.filePaths[0]) return null;
  selectedWorkspacePath = await fs.realpath(result.filePaths[0]);
  await fs.writeFile(WORKSPACE_SETTINGS, JSON.stringify({ path: selectedWorkspacePath }), "utf8");
  return getWorkspaceSnapshot(selectedWorkspacePath);
});

ipcMain.handle("teachit:workspace-read", async (event, relativePath) => {
  if (!isMainWindow(event.sender)) throw new Error("Workspace access is available only to Zenvas.");
  const root = await getWorkspaceRoot();
  if (!root) throw new Error("Choose a project folder first.");
  return readWorkspaceFile(root, relativePath);
});

ipcMain.handle("teachit:workspace-read-document", async (event, relativePath) => {
  if (!isMainWindow(event.sender)) throw new Error("Workspace access is available only to Zenvas.");
  const root = await getWorkspaceRoot();
  if (!root) throw new Error("Choose a project folder first.");
  return readWorkspaceDocument(root, relativePath);
});

ipcMain.handle("teachit:workspace-run", async (event, relativePath) => {
  if (!isMainWindow(event.sender)) throw new Error("Code execution is available only to Zenvas.");
  const root = await getWorkspaceRoot();
  if (!root) throw new Error("Choose a project folder first.");
  return runWorkspaceProgram(root, relativePath);
});

ipcMain.handle("teachit:workspace-write", async (event, relativePath, contents) => {
  if (!isMainWindow(event.sender)) throw new Error("Workspace access is available only to Zenvas.");
  if (typeof contents !== "string" || Buffer.byteLength(contents, "utf8") > MAX_WORKSPACE_FILE_BYTES) {
    throw new Error("Zenvas can save text files up to 2 MB.");
  }
  const root = await getWorkspaceRoot();
  if (!root) throw new Error("Choose a project folder first.");
  const target = resolveWorkspacePath(root, relativePath);
  const stats = await fs.lstat(target);
  if (!stats.isFile() || stats.isSymbolicLink()) throw new Error("Zenvas can only save regular files in the project folder.");
  const realTarget = await fs.realpath(target);
  const relative = path.relative(root, realTarget);
  if (!relative || relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) throw new Error("That file is outside the selected project folder.");
  await fs.writeFile(realTarget, contents, "utf8");
  return true;
});

ipcMain.handle("teachit:workspace-create", async (event, name) => {
  if (!isMainWindow(event.sender)) throw new Error("Workspace access is available only to Zenvas.");
  if (typeof name !== "string" || path.basename(name) !== name || !/^[\w][\w .()-]*\.(html?|css|scss|sass|less|mjs|cjs|jsx|tsx?|js|json|markdown|md|txt|pyw?|c|h|cc|cpp|cxx|hpp|java|go|rs|php|sql|ya?ml|xml|svg|vue|rb|sh|bash|toml|ini|kts?|swift|scala|pl|lua|r|exs?|erl|hrl|clj|cljs|cljc|elm|lhs?|fsx?|vb|cs|dart)$/i.test(name)) {
    throw new Error("Use a simple source filename, such as main.py, app.js, or main.cpp.");
  }
  const root = await getWorkspaceRoot();
  if (!root) throw new Error("Choose a project folder first.");
  await fs.writeFile(path.join(root, name), "", { encoding: "utf8", flag: "wx" });
  return getWorkspaceSnapshot(root);
});

ipcMain.handle("teachit:export-page-pdf", async (event, html, suggestedName, landscape) => {
  if (!isMainWindow(event.sender)) throw new Error("PDF export is available only from Zenvas.");
  if (typeof html !== "string" || Buffer.byteLength(html, "utf8") > MAX_PDF_HTML_BYTES) {
    throw new Error("This whiteboard page is too large to export as a PDF.");
  }

  const baseName = typeof suggestedName === "string"
    ? path.basename(suggestedName).replace(/[\\/:*?\"<>|\u0000-\u001f]/g, "-").trim().replace(/\.pdf$/i, "")
    : "Whiteboard";
  const fileName = `${baseName || "Whiteboard"}.pdf`;
  const result = await dialog.showSaveDialog(mainWindow, {
    title: "Save whiteboard page as PDF",
    defaultPath: path.join(app.getPath("documents"), fileName),
    buttonLabel: "Save PDF",
    filters: [{ name: "PDF", extensions: ["pdf"] }],
  });
  if (result.canceled || !result.filePath) return false;

  const destination = result.filePath.toLowerCase().endsWith(".pdf")
    ? result.filePath
    : `${result.filePath.replace(/\.[^./\\]+$/, "")}.pdf`;
  const temporaryDirectory = await fs.mkdtemp(path.join(os.tmpdir(), "zenvas-pdf-"));
  const temporaryHtmlPath = path.join(temporaryDirectory, "page.html");
  let pdfWindow;
  try {
    pdfWindow = new BrowserWindow({
      show: false,
      width: 1200,
      height: 900,
      webPreferences: { contextIsolation: true, sandbox: true },
    });
    await fs.writeFile(temporaryHtmlPath, html, "utf8");
    await pdfWindow.loadFile(temporaryHtmlPath);
    const pdf = await pdfWindow.webContents.printToPDF({
      pageSize: "A4",
      landscape: Boolean(landscape),
      printBackground: true,
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
    });
    await fs.writeFile(destination, pdf);
    return true;
  } finally {
    if (pdfWindow && !pdfWindow.isDestroyed()) pdfWindow.destroy();
    await fs.rm(temporaryDirectory, { recursive: true, force: true });
  }
});

function isMainWindow(webContents) {
  return mainWindow && !mainWindow.isDestroyed() && webContents === mainWindow.webContents;
}

function setRecordingTarget() {
  session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
    if (!mainWindow || mainWindow.isDestroyed()) return callback(null);
    try {
      const expectedId = mainWindow.getMediaSourceId();
      const sources = await desktopCapturer.getSources({
        types: ["window"],
        thumbnailSize: { width: 0, height: 0 },
      });
      const appSource = sources.find((source) => source.id === expectedId);
      callback(appSource ? { video: appSource } : null);
    } catch (error) {
      console.error("Could not capture the Zenvas window.", error);
      callback(null);
    }
  });
}

function configureMediaPermissions() {
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    if (!isMainWindow(webContents)) return callback(false);
    if (permission === "media") {
      const requested = details.mediaTypes ?? [];
      return callback(requested.every((type) => type === "audio" || type === "video"));
    }
    if (permission === "display-capture") return callback(true);
    callback(false);
  });
}

function closeRecordingWriter() {
  const writer = recordingWriter;
  recordingWriter = undefined;
  recordingPath = undefined;
  if (!writer) return Promise.resolve();
  return new Promise((resolve, reject) => {
    writer.once("error", reject);
    writer.once("finish", resolve);
    writer.end();
  });
}

ipcMain.handle("teachit:recording-start", async (event, mimeType) => {
  if (!isMainWindow(event.sender) || recordingWriter) return { error: "A recording is already active." };
  if (typeof mimeType !== "string" || !mimeType.startsWith("video/mp4")) {
    return { error: "Zenvas recording is configured for MP4 video." };
  }
  const timestamp = new Date().toISOString().replace(/[T:]/g, "-").replace(/\.\d+Z$/, "Z");
  const result = await dialog.showSaveDialog(mainWindow, {
    title: "Save Zenvas recording",
    defaultPath: path.join(app.getPath("videos"), `Zenvas-Recording-${timestamp}.mp4`),
    filters: [{ name: "MPEG-4 Video", extensions: ["mp4"] }],
  });
  if (result.canceled || !result.filePath) return { cancelled: true };
  recordingPath = result.filePath.toLowerCase().endsWith(".mp4") ? result.filePath : `${result.filePath}.mp4`;
  recordingWriter = createWriteStream(recordingPath, { flags: "w" });
  try {
    await once(recordingWriter, "open");
  } catch (error) {
    recordingWriter = undefined;
    recordingPath = undefined;
    throw error;
  }
  return { cancelled: false };
});

ipcMain.handle("teachit:recording-chunk", async (event, data) => {
  if (!isMainWindow(event.sender) || !recordingWriter) throw new Error("No Zenvas recording is active.");
  const writer = recordingWriter;
  if (!writer.write(Buffer.from(data))) await once(writer, "drain");
});

ipcMain.handle("teachit:recording-finish", async (event) => {
  if (!isMainWindow(event.sender) || !recordingWriter) return { filePath: null };
  const savedPath = recordingPath;
  await closeRecordingWriter();
  return { filePath: savedPath };
});

ipcMain.handle("teachit:recording-cancel", async (event) => {
  if (!isMainWindow(event.sender) || !recordingWriter) return;
  const cancelledPath = recordingPath;
  const writer = recordingWriter;
  recordingWriter = undefined;
  recordingPath = undefined;
  writer.destroy();
  await once(writer, "close").catch(() => undefined);
  if (cancelledPath) await fs.rm(cancelledPath, { force: true });
});

app.on("second-instance", (_event, commandLine) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

function resolveAppFile(url) {
  const pathname = decodeURIComponent(new URL(url).pathname);
  const requestedPath = path.resolve(appRoot, `.${pathname}`);
  if (requestedPath !== appRoot && !requestedPath.startsWith(`${appRoot}${path.sep}`)) {
    return path.join(appRoot, "index.html");
  }
  return requestedPath;
}

async function createWindow() {
  configureMediaPermissions();
  setRecordingTarget();
  await protocol.handle("whiteboard", (request) => {
    const filePath = resolveAppFile(request.url);
    return net.fetch(pathToFileURL(filePath).toString());
  });

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 800,
    minHeight: 600,
    title: "Zenvas",
    icon: path.join(__dirname, "zenvas-icon.png"),
    backgroundColor: "#f8f9fa",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, "preload.cjs"),
    },
  });

  mainWindow.webContents.on("did-finish-load", () => {
    windowReady = true;
  });
  await mainWindow.loadURL("whiteboard://app/index.html");
}

app.whenReady().then(() => {
  if (!hasSingleInstanceLock) return;
  if (process.platform === "darwin") {
    app.dock?.setIcon(path.join(__dirname, "zenvas-icon.png"));
  }
  app.setAsDefaultProtocolClient("teachit");
  return createWindow();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    windowReady = false;
    createWindow();
  }
});
