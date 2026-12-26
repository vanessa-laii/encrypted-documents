const { app, BrowserWindow, ipcMain, dialog, shell } = require("electron");
const path = require("path");
const fs = require("fs/promises");
const { existsSync, mkdirSync } = require("fs");
const mammoth = require("mammoth");
const HTMLtoDOCX = require("html-to-docx");
const {
  encryptBuffer,
  decryptBuffer,
  isEncryptedBuffer,
  looksLikeOfficeEncrypted,
} = require("./crypto.cjs");

const isDev = !app.isPackaged;
let mainWindow;
let vaultDir;

function defaultVault() {
  return path.join(app.getPath("documents"), "Document Reader");
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: "#f9fbfd",
    title: "Document Reader",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (isDev) {
    mainWindow.loadURL("http://127.0.0.1:5173");
  } else {
    mainWindow.loadFile(path.join(__dirname, "../dist/index.html"));
  }
}

app.whenReady().then(async () => {
  vaultDir = defaultVault();
  if (!existsSync(vaultDir)) mkdirSync(vaultDir, { recursive: true });
  createWindow();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

function payloadToHtml(title, html) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(
    title
  )}</title></head><body>${html || ""}</body></html>`;
}

function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function htmlToPlain(html) {
  return String(html || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

async function readDocument(filePath, password) {
  const buf = await fs.readFile(filePath);
  const ext = path.extname(filePath).toLowerCase();

  if (isEncryptedBuffer(buf)) {
    if (!password) {
      return { needsPassword: true, filePath, title: path.basename(filePath) };
    }
    let inner;
    try {
      inner = decryptBuffer(buf, password);
    } catch {
      return { error: "Wrong password.", needsPassword: true, filePath };
    }
    const json = JSON.parse(inner.toString("utf8"));
    return {
      filePath,
      title: json.title || path.basename(filePath, ext),
      html: json.html || "",
      encrypted: true,
      format: "edoc",
    };
  }

  if (looksLikeOfficeEncrypted(buf) || ext === ".doc") {
    return {
      error:
        "This looks like a password-protected or old binary Word file. Open it in Microsoft Word, save as .docx without a Word password (or copy the text), then open that file here. Document Reader uses its own optional encryption instead of Word's Office format.",
    };
  }

  if (ext === ".docx") {
    const result = await mammoth.convertToHtml({ buffer: buf });
    return {
      filePath,
      title: path.basename(filePath, ext),
      html: result.value,
      encrypted: false,
      format: "docx",
      messages: result.messages?.map((m) => m.message) || [],
    };
  }

  if (ext === ".txt" || ext === ".md" || ext === ".html") {
    const text = buf.toString("utf8");
    const html =
      ext === ".html"
        ? text
        : `<p>${escapeHtml(text).replaceAll("\n", "</p><p>")}</p>`;
    return {
      filePath,
      title: path.basename(filePath, ext),
      html,
      encrypted: false,
      format: ext.slice(1),
    };
  }

  if (ext === ".edoc") {
    return { error: "This .edoc file is damaged or not a Document Reader file." };
  }

  return { error: `Unsupported file type: ${ext || "(none)"}` };
}

async function writeDocument({ filePath, title, html, password, format }) {
  const chosenFormat = format || path.extname(filePath).slice(1).toLowerCase() || "edoc";

  const protect = typeof password === "string" && password.trim().length > 0;
  if (protect) {
    const payload = Buffer.from(
      JSON.stringify({
        v: 1,
        title,
        html,
        updatedAt: new Date().toISOString(),
      }),
      "utf8"
    );
    const out = encryptBuffer(payload, password);
    const dest = filePath.endsWith(".edoc") ? filePath : `${filePath.replace(/\.[^.]+$/, "")}.edoc`;
    await fs.writeFile(dest, out);
    return { filePath: dest, encrypted: true };
  }

  if (chosenFormat === "txt") {
    await fs.writeFile(filePath, htmlToPlain(html), "utf8");
    return { filePath, encrypted: false };
  }

  if (chosenFormat === "html") {
    await fs.writeFile(filePath, payloadToHtml(title, html), "utf8");
    return { filePath, encrypted: false };
  }

  const htmlDoc = payloadToHtml(title, html);
  const docx = await HTMLtoDOCX(htmlDoc, null, {
    title,
    orientation: "portrait",
    margins: { top: 720, right: 720, bottom: 720, left: 720 },
  });
  const dest = filePath.endsWith(".docx") ? filePath : `${filePath.replace(/\.[^.]+$/, "")}.docx`;
  await fs.writeFile(dest, docx);
  return { filePath: dest, encrypted: false };
}

ipcMain.handle("vault:get", async () => vaultDir);

ipcMain.handle("vault:choose", async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "Choose a folder for your documents",
    defaultPath: vaultDir,
    properties: ["openDirectory", "createDirectory"],
  });
  if (result.canceled || !result.filePaths[0]) return vaultDir;
  vaultDir = result.filePaths[0];
  if (!existsSync(vaultDir)) mkdirSync(vaultDir, { recursive: true });
  return vaultDir;
});

ipcMain.handle("vault:list", async () => {
  const names = await fs.readdir(vaultDir, { withFileTypes: true });
  const files = [];
  for (const entry of names) {
    if (!entry.isFile()) continue;
    const ext = path.extname(entry.name).toLowerCase();
    if (![".edoc", ".docx", ".txt", ".html", ".md"].includes(ext)) continue;
    const filePath = path.join(vaultDir, entry.name);
    const stat = await fs.stat(filePath);
    const head = Buffer.alloc(5);
    const fh = await fs.open(filePath, "r");
    await fh.read(head, 0, 5, 0);
    await fh.close();
    files.push({
      name: entry.name,
      filePath,
      ext,
      size: stat.size,
      mtime: stat.mtime.toISOString(),
      encrypted: head.equals(Buffer.from("EDOC1")) || ext === ".edoc",
    });
  }
  files.sort((a, b) => new Date(b.mtime) - new Date(a.mtime));
  return files;
});

ipcMain.handle("vault:reveal", async (_e, filePath) => {
  if (filePath) shell.showItemInFolder(filePath);
  else shell.openPath(vaultDir);
});

ipcMain.handle("doc:new", async () => {
  return {
    filePath: null,
    title: "Untitled",
    html: "<p></p>",
    encrypted: false,
    format: "docx",
  };
});

ipcMain.handle("doc:pick-open", async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "Open document",
    defaultPath: vaultDir,
    properties: ["openFile"],
    filters: [
      { name: "Documents", extensions: ["edoc", "docx", "txt", "html", "md"] },
      { name: "All files", extensions: ["*"] },
    ],
  });
  if (result.canceled || !result.filePaths[0]) return { canceled: true };
  return readDocument(result.filePaths[0], null);
});

ipcMain.handle("doc:open", async (_e, { filePath, password }) => {
  return readDocument(filePath, password);
});

ipcMain.handle("doc:save", async (_e, payload) => {
  let filePath = payload.filePath;
  if (!filePath) {
    const suggested =
      payload.password
        ? `${payload.title || "Untitled"}.edoc`
        : `${payload.title || "Untitled"}.docx`;
    const result = await dialog.showSaveDialog(mainWindow, {
      title: payload.password ? "Save encrypted document" : "Save document",
      defaultPath: path.join(vaultDir, suggested),
      filters: payload.password
        ? [{ name: "Encrypted Document Reader", extensions: ["edoc"] }]
        : [
            { name: "Word document", extensions: ["docx"] },
            { name: "Plain text", extensions: ["txt"] },
          ],
    });
    if (result.canceled || !result.filePath) return { canceled: true };
    filePath = result.filePath;
  }
  const format = path.extname(filePath).slice(1).toLowerCase();
  return writeDocument({ ...payload, filePath, format });
});

ipcMain.handle("doc:export-pdf", async (_e, { title, html }) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: "Download as PDF",
    defaultPath: path.join(vaultDir, `${title || "Untitled"}.pdf`),
    filters: [{ name: "PDF", extensions: ["pdf"] }],
  });
  if (result.canceled || !result.filePath) return { canceled: true };

  const printWin = new BrowserWindow({
    show: false,
    webPreferences: { offscreen: true },
  });
  const body = payloadToHtml(title, html);
  await printWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(body)}`);
  const pdf = await printWin.webContents.printToPDF({
    printBackground: true,
    pageSize: "Letter",
    margins: { marginType: "default" },
  });
  await fs.writeFile(result.filePath, pdf);
  printWin.close();
  return { filePath: result.filePath };
});
