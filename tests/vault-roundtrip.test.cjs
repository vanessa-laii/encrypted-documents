/**
 * Node round-trip tests for Cabinet save/open/encrypt.
 * Mirrors electron/main.cjs readDocument/writeDocument payload format.
 */
const assert = require("node:assert/strict");
const fs = require("fs/promises");
const path = require("path");
const {
  encryptBuffer,
  decryptBuffer,
  isEncryptedBuffer,
  looksLikeOfficeEncrypted,
} = require("../electron/crypto.cjs");

const VAULT = path.join(__dirname, "tmp-vault");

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

async function writeTxt(filePath, html) {
  await fs.writeFile(filePath, htmlToPlain(html), "utf8");
  return { filePath, encrypted: false };
}

async function writeEdoc(filePath, { title, html, password }) {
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

async function readLikeMain(filePath, password) {
  const buf = await fs.readFile(filePath);
  const ext = path.extname(filePath).toLowerCase();

  if (isEncryptedBuffer(buf)) {
    if (!password) {
      return { needsPassword: true, filePath, title: path.basename(filePath), buf };
    }
    let inner;
    try {
      inner = decryptBuffer(buf, password);
    } catch (err) {
      return { error: "Wrong password.", needsPassword: true, filePath, decryptError: err };
    }
    const json = JSON.parse(inner.toString("utf8"));
    return {
      filePath,
      title: json.title || path.basename(filePath, ext),
      html: json.html || "",
      encrypted: true,
      format: "edoc",
      json,
    };
  }

  if (ext === ".txt") {
    return { filePath, text: buf.toString("utf8"), encrypted: false, buf };
  }

  return { filePath, buf, encrypted: false };
}

const results = [];

function record(name, fn) {
  return async () => {
    try {
      await fn();
      results.push({ name, status: "PASS" });
      console.log(`PASS  ${name}`);
    } catch (err) {
      results.push({ name, status: "FAIL", error: err.message, stack: err.stack });
      console.log(`FAIL  ${name}`);
      console.log(`      ${err.message}`);
    }
  };
}

async function main() {
  await fs.rm(VAULT, { recursive: true, force: true });
  await fs.mkdir(VAULT, { recursive: true });

  await record("1) SAVE unencrypted .txt then READ back", async () => {
    const html = "<p>Hello Cabinet</p><p>Line two</p>";
    const filePath = path.join(VAULT, "plain.txt");
    await writeTxt(filePath, html);
    const read = await readLikeMain(filePath, null);
    assert.equal(read.encrypted, false);
    assert.equal(read.text, htmlToPlain(html));
    assert.equal(read.text.includes("Hello Cabinet"), true);
    assert.equal(read.text.includes("Line two"), true);
  })();

  await record("2) SAVE encrypted .edoc then READ with correct password", async () => {
    const title = "Secret Memo";
    const html = "<p>Confidential body</p>";
    const password = "correct-horse";
    const filePath = path.join(VAULT, "secret.edoc");
    await writeEdoc(filePath, { title, html, password });
    const buf = await fs.readFile(filePath);
    assert.equal(isEncryptedBuffer(buf), true);
    const read = await readLikeMain(filePath, password);
    assert.equal(read.encrypted, true);
    assert.equal(read.title, title);
    assert.equal(read.html, html);
    assert.equal(read.json.v, 1);
    assert.ok(read.json.updatedAt);
  })();

  await record("3) Wrong password fails; no password is detectable as encrypted", async () => {
    const filePath = path.join(VAULT, "secret.edoc");
    const buf = await fs.readFile(filePath);
    assert.equal(isEncryptedBuffer(buf), true);
    assert.equal(buf.subarray(0, 5).toString("utf8"), "EDOC1");

    const noPw = await readLikeMain(filePath, null);
    assert.equal(noPw.needsPassword, true);

    const wrong = await readLikeMain(filePath, "not-the-password");
    assert.equal(wrong.error, "Wrong password.");
    assert.equal(wrong.needsPassword, true);
    assert.ok(wrong.decryptError);

    assert.throws(() => decryptBuffer(buf, "wrong"), /Unsupported state|unable to authenticate|auth/i);
  })();

  await record("4) EDIT then re-save encrypted; re-open has new html", async () => {
    const filePath = path.join(VAULT, "secret.edoc");
    const password = "correct-horse";
    const first = await readLikeMain(filePath, password);
    assert.equal(first.html, "<p>Confidential body</p>");
    const newHtml = "<p>Updated after edit</p>";
    await writeEdoc(filePath, { title: first.title, html: newHtml, password });
    const second = await readLikeMain(filePath, password);
    assert.equal(second.html, newHtml);
    assert.notEqual(second.html, "<p>Confidential body</p>");
  })();

  await record("5) REMOVE password: write inner JSON as plaintext; not encrypted", async () => {
    const filePath = path.join(VAULT, "secret.edoc");
    const password = "correct-horse";
    const opened = await readLikeMain(filePath, password);
    const plainPath = path.join(VAULT, "unprotected.txt");
    await writeTxt(plainPath, opened.html);
    const buf = await fs.readFile(plainPath);
    assert.equal(isEncryptedBuffer(buf), false);
    const text = buf.toString("utf8");
    assert.equal(text.includes("Updated after edit"), true);
  })();

  await record("6) looksLikeOfficeEncrypted empty/small vs OLE magic", async () => {
    assert.equal(looksLikeOfficeEncrypted(Buffer.alloc(0)), false);
    assert.equal(looksLikeOfficeEncrypted(Buffer.from([0xd0, 0xcf])), false);
    assert.equal(looksLikeOfficeEncrypted(null), false);
    const ole = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    assert.equal(looksLikeOfficeEncrypted(ole), true);
    const olePlus = Buffer.concat([ole, Buffer.from("more")]);
    assert.equal(looksLikeOfficeEncrypted(olePlus), true);
    const notOle = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0, 0, 0, 0]);
    assert.equal(looksLikeOfficeEncrypted(notOle), false);
  })();

  await record("7) Unicode / special characters in title and html", async () => {
    const title = "Café 日本語 🔒 <script> & quotes \" '";
    const html = "<p>Ñoño — em—dash • bullets</p><p>Math: ∑ π ≈ 3.14</p>";
    const password = "пароль-密码";
    const filePath = path.join(VAULT, "unicode.edoc");
    await writeEdoc(filePath, { title, html, password });
    const read = await readLikeMain(filePath, password);
    assert.equal(read.title, title);
    assert.equal(read.html, html);

    const txtPath = path.join(VAULT, "unicode.txt");
    await writeTxt(txtPath, html);
    const txt = await readLikeMain(txtPath, null);
    assert.equal(txt.text.includes("Ñoño"), true);
    assert.equal(txt.text.includes("∑"), true);
  })();

  await record("8) html-to-docx + mammoth round-trip (optional)", async () => {
    let HTMLtoDOCX;
    let mammoth;
    try {
      HTMLtoDOCX = require("html-to-docx");
      mammoth = require("mammoth");
    } catch (err) {
      const e = new Error(`SKIPPED: ${err.message}`);
      e.skipped = true;
      throw e;
    }
    const html = "<h1>Tiny</h1><p>Hello from Cabinet test.</p>";
    const htmlDoc = `<!DOCTYPE html><html><body>${html}</body></html>`;
    const docxPath = path.join(VAULT, "tiny.docx");
    const docx = await HTMLtoDOCX(htmlDoc, null, {
      title: "Tiny",
      orientation: "portrait",
      margins: { top: 720, right: 720, bottom: 720, left: 720 },
    });
    await fs.writeFile(docxPath, docx);
    const result = await mammoth.convertToHtml({ path: docxPath });
    const out = result.value || "";
    assert.equal(out.toLowerCase().includes("hello from cabinet test"), true);
  })();

  const failed = results.filter((r) => r.status === "FAIL");
  console.log("\n--- summary ---");
  for (const r of results) {
    console.log(`${r.status} ${r.name}${r.error ? " :: " + r.error : ""}`);
  }
  await fs.writeFile(
    path.join(__dirname, "tmp-vault", "last-run.json"),
    JSON.stringify(results, null, 2),
    "utf8"
  );
  process.exit(failed.length ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
