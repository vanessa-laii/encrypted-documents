import { useCallback, useEffect, useRef, useState } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import TextAlign from "@tiptap/extension-text-align";
import Placeholder from "@tiptap/extension-placeholder";
import PasswordModal, { isUsablePassword } from "./PasswordModal.jsx";
import FindBar from "./FindBar.jsx";
import {
  collectMatches,
  SearchHighlight,
  paintMatches,
  clearMatches,
  jumpToMatch,
  replaceMatch,
  replaceAllMatches,
} from "./search.js";
import {
  UndoIcon,
  RedoIcon,
  PdfIcon,
  SearchIcon,
  AlignLeftIcon,
  AlignCenterIcon,
  BulletIcon,
  NumberIcon,
} from "./icons.jsx";

const TITLE_MAX = 80;

function formatWhen(iso) {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return "";
  }
}

function DocsMark({ onClick }) {
  return (
    <button type="button" className="docs-mark" onClick={onClick} title="Open file list" aria-label="Open file list">
      <svg width="36" height="46" viewBox="0 0 28 36" aria-hidden="true">
        <path fill="#4285f4" d="M18 0H4C1.8 0 0 1.8 0 4v28c0 2.2 1.8 4 4 4h20c2.2 0 4-1.8 4-4V10L18 0z" />
        <path fill="#a1c2fa" d="M18 0v8c0 1.1.9 2 2 2h8L18 0z" />
        <path fill="#fff" d="M6 18h16v2H6zm0 4h16v2H6zm0 4h10v2H6z" />
      </svg>
    </button>
  );
}

const TEXT_STYLES = [
  { id: "normal", label: "Normal text", className: "sample-normal", apply: (ed) => ed.chain().focus().setParagraph().run() },
  { id: "title", label: "Title", className: "sample-title", apply: (ed) => ed.chain().focus().setHeading({ level: 1 }).run() },
  { id: "subtitle", label: "Subtitle", className: "sample-subtitle", apply: (ed) => ed.chain().focus().setHeading({ level: 2 }).run() },
  { id: "h1", label: "Heading 1", className: "sample-h1", apply: (ed) => ed.chain().focus().setHeading({ level: 3 }).run() },
];

function Menu({ id, label, open, setOpen, children }) {
  return (
    <div className="menu-wrap">
      <button
        type="button"
        className={`menu-btn ${open === id ? "open" : ""}`}
        onClick={() => setOpen(open === id ? null : id)}
      >
        {label}
      </button>
      {open === id && <div className="menu">{children}</div>}
    </div>
  );
}

export default function App() {
  const [vault, setVault] = useState("");
  const [files, setFiles] = useState([]);
  const [title, setTitle] = useState("Untitled document");
  const [filePath, setFilePath] = useState(null);
  const [encrypted, setEncrypted] = useState(false);
  const [password, setPassword] = useState("");
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState("");
  const [pwMode, setPwMode] = useState(null);
  const [pendingOpen, setPendingOpen] = useState(null);
  const [error, setError] = useState("");
  const [menu, setMenu] = useState(null);
  const [styleOpen, setStyleOpen] = useState(false);
  const [titleEditing, setTitleEditing] = useState(false);
  const [pageMode, setPageMode] = useState("edit");
  const [filePicker, setFilePicker] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [replaceMode, setReplaceMode] = useState(false);
  const [findQuery, setFindQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [matchIndex, setMatchIndex] = useState(0);
  const [matchCount, setMatchCount] = useState(0);
  const rootRef = useRef(null);
  const findInputRef = useRef(null);
  const matchesRef = useRef([]);
  const matchIndexRef = useRef(0);
  const saveAsRef = useRef(false);

  const editor = useEditor({
    extensions: [
      StarterKit,
      Underline,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Placeholder.configure({ placeholder: "" }),
      SearchHighlight,
    ],
    content: "<p></p>",
    editable: true,
    onUpdate: () => setDirty(true),
  });

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(pageMode === "edit");
  }, [editor, pageMode]);

  const refresh = useCallback(async () => {
    if (!window.cabinet) return;
    const list = await window.cabinet.listVault();
    setFiles(list);
  }, []);

  useEffect(() => {
    (async () => {
      if (!window.cabinet) {
        setStatus("Saved");
        return;
      }
      setVault(await window.cabinet.getVault());
      await refresh();
      setStatus("Ready");
    })();
  }, [refresh]);

  useEffect(() => {
    function onDocClick(e) {
      const t = e.target;
      if (!rootRef.current?.querySelector(".menubar")?.contains(t)) setMenu(null);
      if (!rootRef.current?.querySelector(".style-picker")?.contains(t)) setStyleOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const refreshSearch = useCallback(
    (query = findQuery, nextIndex = matchIndexRef.current, shouldJump = true) => {
      if (!editor) return;
      const matches = collectMatches(editor.state.doc, query, { caseSensitive, wholeWord });
      matchesRef.current = matches;
      setMatchCount(matches.length);
      const idx = matches.length ? Math.min(Math.max(nextIndex, 0), matches.length - 1) : 0;
      matchIndexRef.current = idx;
      setMatchIndex(idx);
      paintMatches(editor, matches, idx);
      if (shouldJump && matches[idx]) jumpToMatch(editor, matches[idx]);
    },
    [editor, findQuery, caseSensitive, wholeWord]
  );

  const openFind = useCallback(
    (withReplace) => {
      setMenu(null);
      setFindOpen(true);
      setReplaceMode(!!withReplace);
      setTimeout(() => findInputRef.current?.focus(), 0);
      if (findQuery) refreshSearch(findQuery, matchIndexRef.current);
    },
    [findQuery, refreshSearch]
  );

  const closeFind = useCallback(() => {
    setFindOpen(false);
    clearMatches(editor);
    editor?.commands.focus();
  }, [editor]);

  useEffect(() => {
    if (!findOpen || !editor) return;
    refreshSearch(findQuery, 0);
  }, [findQuery, caseSensitive, wholeWord, findOpen, editor, refreshSearch]);

  useEffect(() => {
    if (!editor || !findOpen) return;
    const onUpdate = () => refreshSearch(findQuery, matchIndexRef.current, false);
    editor.on("update", onUpdate);
    return () => editor.off("update", onUpdate);
  }, [editor, findOpen, findQuery, refreshSearch]);

  const goNext = useCallback(() => {
    const matches = matchesRef.current;
    if (!matches.length) return;
    const idx = (matchIndexRef.current + 1) % matches.length;
    matchIndexRef.current = idx;
    setMatchIndex(idx);
    paintMatches(editor, matches, idx);
    jumpToMatch(editor, matches[idx]);
  }, [editor]);

  const goPrev = useCallback(() => {
    const matches = matchesRef.current;
    if (!matches.length) return;
    const idx = (matchIndexRef.current - 1 + matches.length) % matches.length;
    matchIndexRef.current = idx;
    setMatchIndex(idx);
    paintMatches(editor, matches, idx);
    jumpToMatch(editor, matches[idx]);
  }, [editor]);

  useEffect(() => {
    function onKey(e) {
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && key === "f") {
        e.preventDefault();
        openFind(false);
      }
      if ((e.ctrlKey || e.metaKey) && key === "h") {
        e.preventDefault();
        openFind(true);
      }
      if (e.key === "F3") {
        e.preventDefault();
        if (!findOpen) openFind(replaceMode);
        else if (e.shiftKey) goPrev();
        else goNext();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openFind, findOpen, replaceMode, goNext, goPrev]);

  function onReplaceOne() {
    const matches = matchesRef.current;
    const current = matches[matchIndex];
    if (!current) return;
    replaceMatch(editor, current, replacement);
    setTimeout(() => refreshSearch(findQuery, matchIndexRef.current), 0);
  }

  function onReplaceAll() {
    replaceAllMatches(editor, matchesRef.current, replacement);
    setTimeout(() => refreshSearch(findQuery, 0), 0);
  }

  function applyDoc(doc) {
    if (doc.error) {
      setError(doc.error);
      setStatus(doc.error);
      if (doc.needsPassword) {
        setPendingOpen(doc.filePath);
        setPwMode("unlock");
      }
      return false;
    }
    if (doc.needsPassword) {
      setPendingOpen(doc.filePath);
      setPwMode("unlock");
      setError("");
      return false;
    }
    setTitle((doc.title || "Untitled document").slice(0, TITLE_MAX));
    setFilePath(doc.filePath);
    setEncrypted(!!doc.encrypted);
    if (!doc.encrypted) setPassword("");
    editor?.commands.setContent(doc.html || "<p></p>");
    setDirty(false);
    setError("");
    setFilePicker(false);
    setTitleEditing(false);
    setStatus("All changes saved");
    return true;
  }

  async function openFile(path, pass) {
    const doc = await window.cabinet.openPath(path, pass || null);
    const ok = applyDoc(doc);
    if (ok && pass) setPassword(pass);
    return { ok, doc };
  }

  async function onNew() {
    setMenu(null);
    const doc = await window.cabinet.newDocument();
    setPassword("");
    applyDoc({ ...doc, title: "Untitled document", encrypted: false });
  }

  async function onOpenAnywhere() {
    setMenu(null);
    const doc = await window.cabinet.pickOpen();
    if (doc.canceled) return;
    applyDoc(doc);
  }

  async function saveWith(pass, clearPath) {
    const html = editor.getHTML();
    const result = await window.cabinet.save({
      filePath: clearPath ? null : filePath,
      title,
      html,
      password: pass || "",
    });
    if (result.canceled) return;
    setFilePath(result.filePath);
    setEncrypted(!!result.encrypted);
    if (!result.encrypted) setPassword("");
    setDirty(false);
    setStatus("All changes saved");
    await refresh();
  }

  async function onSave() {
    setMenu(null);
    saveAsRef.current = false;
    if (encrypted && !password) {
      setPwMode("save");
      return;
    }
    await saveWith(encrypted ? password : "");
  }

  async function onSaveAs() {
    setMenu(null);
    if (encrypted && !password) {
      saveAsRef.current = true;
      setPwMode("save");
      return;
    }
    await saveWith(encrypted ? password : "", true);
  }

  async function onExportPdf() {
    setMenu(null);
    const result = await window.cabinet.exportPdf({
      title,
      html: editor.getHTML(),
    });
    if (result.canceled) return;
    setStatus("PDF downloaded");
  }

  async function chooseVault() {
    setMenu(null);
    const next = await window.cabinet.chooseVault();
    setVault(next);
    await refresh();
  }

  async function handlePassword(value, confirm) {
    if (pwMode === "unlock") {
      if (!value) {
        setError("Enter the password.");
        return;
      }
      const { ok } = await openFile(pendingOpen, value);
      if (!ok) return;
      setPwMode(null);
      setPendingOpen(null);
      return;
    }
    if (pwMode === "set" || pwMode === "save") {
      if (pwMode === "set" && !isUsablePassword(value)) {
        setError("Use at least 4 characters. A blank or spaces-only password is not allowed.");
        return;
      }
      if (pwMode === "save" && !value) {
        setError("Enter the password.");
        return;
      }
      if (confirm !== undefined && value !== confirm) {
        setError("Passwords do not match.");
        return;
      }
      const asCopy = pwMode === "set" || saveAsRef.current;
      saveAsRef.current = false;
      setPassword(value);
      setEncrypted(true);
      setPwMode(null);
      await saveWith(value, asCopy);
      return;
    }
    if (pwMode === "remove") {
      setPassword("");
      setEncrypted(false);
      setPwMode(null);
      await saveWith("", true);
    }
  }

  if (!editor) return null;

  const heading = editor.isActive("heading", { level: 1 })
    ? "Title"
    : editor.isActive("heading", { level: 2 })
      ? "Subtitle"
      : editor.isActive("heading", { level: 3 })
        ? "Heading 1"
        : "Normal text";

  return (
    <div className="app" ref={rootRef}>
      <header className="docs-header">
        <DocsMark
          onClick={() => {
            setFilePicker(true);
            refresh();
          }}
        />
        <div className="header-main">
          <div className="title-row">
            {titleEditing ? (
              <input
                className="doc-title"
                value={title}
                maxLength={TITLE_MAX}
                style={{ width: `${Math.min(Math.max(title.length, 14), TITLE_MAX) + 2}ch` }}
                onChange={(e) => {
                  setTitle(e.target.value.slice(0, TITLE_MAX));
                  setDirty(true);
                }}
                onBlur={() => setTitleEditing(false)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === "Escape") {
                    e.preventDefault();
                    setTitleEditing(false);
                  }
                }}
                aria-label="Document title"
                autoFocus
              />
            ) : (
              <h1
                className="doc-title-view"
                title="Click to rename"
                onClick={() => setTitleEditing(true)}
              >
                {title || "Untitled document"}
              </h1>
            )}
            <span className="doc-status">
              {encrypted ? "Protected" : dirty ? "Unsaved" : status || "Saved"}
              {titleEditing ? ` · ${title.length}/${TITLE_MAX}` : ""}
            </span>
          </div>
          <nav className="menubar">
            <Menu id="file" label="File" open={menu} setOpen={setMenu}>
              <button type="button" onClick={onNew}>
                New <kbd>Ctrl+N</kbd>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenu(null);
                  setFilePicker(true);
                  refresh();
                }}
              >
                Open <kbd>Ctrl+O</kbd>
              </button>
              <button type="button" onClick={onOpenAnywhere}>
                Open from computer…
              </button>
              <hr />
              <button type="button" onClick={onSave}>
                Save <kbd>Ctrl+S</kbd>
              </button>
              <button type="button" onClick={onSaveAs}>
                Save as…
              </button>
              <button type="button" onClick={onExportPdf}>
                Download → PDF
              </button>
              <hr />
              <button
                type="button"
                onClick={() => {
                  setMenu(null);
                  setPwMode("set");
                }}
              >
                Protect with password
              </button>
              <button
                type="button"
                disabled={!encrypted && !password}
                onClick={() => {
                  setMenu(null);
                  setPwMode("remove");
                }}
              >
                Remove password
              </button>
              <hr />
              <button type="button" onClick={chooseVault}>
                Change folder…
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenu(null);
                  window.cabinet.reveal(filePath);
                }}
              >
                Show in Explorer
              </button>
            </Menu>
            <Menu id="edit" label="Edit" open={menu} setOpen={setMenu}>
              <button type="button" onClick={() => { editor.chain().focus().undo().run(); setMenu(null); }}>
                Undo <kbd>Ctrl+Z</kbd>
              </button>
              <button type="button" onClick={() => { editor.chain().focus().redo().run(); setMenu(null); }}>
                Redo <kbd>Ctrl+Y</kbd>
              </button>
              <hr />
              <button type="button" onClick={() => openFind(false)}>
                Find <kbd>Ctrl+F</kbd>
              </button>
              <button type="button" onClick={() => openFind(true)}>
                Find and replace <kbd>Ctrl+H</kbd>
              </button>
            </Menu>
            <Menu id="view" label="View" open={menu} setOpen={setMenu}>
              <button
                type="button"
                onClick={() => {
                  setPageMode("edit");
                  setMenu(null);
                }}
              >
                Editing {pageMode === "edit" ? "✓" : ""}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPageMode("view");
                  setMenu(null);
                }}
              >
                Viewing {pageMode === "view" ? "✓" : ""}
              </button>
            </Menu>
            <Menu id="insert" label="Insert" open={menu} setOpen={setMenu}>
              <button type="button" disabled>
                Image (coming later)
              </button>
            </Menu>
            <Menu id="format" label="Format" open={menu} setOpen={setMenu}>
              <button
                type="button"
                onClick={() => {
                  editor.chain().focus().setParagraph().run();
                  setMenu(null);
                }}
              >
                Normal text
              </button>
              <button
                type="button"
                onClick={() => {
                  editor.chain().focus().toggleHeading({ level: 1 }).run();
                  setMenu(null);
                }}
              >
                Title
              </button>
              <button
                type="button"
                onClick={() => {
                  editor.chain().focus().toggleHeading({ level: 2 }).run();
                  setMenu(null);
                }}
              >
                Subtitle
              </button>
              <button
                type="button"
                onClick={() => {
                  editor.chain().focus().toggleHeading({ level: 3 }).run();
                  setMenu(null);
                }}
              >
                Heading 1
              </button>
            </Menu>
            <Menu id="tools" label="Tools" open={menu} setOpen={setMenu}>
              <button
                type="button"
                onClick={() => {
                  setMenu(null);
                  setPwMode("set");
                }}
              >
                Password protection
              </button>
            </Menu>
            <Menu id="help" label="Help" open={menu} setOpen={setMenu}>
              <button type="button" onClick={() => setMenu(null)}>
                Files save in {vault || "your documents folder"}
              </button>
            </Menu>
          </nav>
        </div>
        <div className="header-actions">
          {encrypted ? <span className="lock-chip">Locked</span> : null}
          <div className="mode-switch" role="group" aria-label="Page mode">
            <button
              type="button"
              className={pageMode === "edit" ? "on" : ""}
              aria-pressed={pageMode === "edit"}
              onClick={() => setPageMode("edit")}
            >
              Edit
            </button>
            <button
              type="button"
              className={pageMode === "view" ? "on" : ""}
              aria-pressed={pageMode === "view"}
              onClick={() => setPageMode("view")}
            >
              View
            </button>
          </div>
          <button type="button" className="save-btn" onClick={onSave}>
            Save
          </button>
        </div>
      </header>

      {pageMode === "edit" && (
      <div className="toolbar-wrap">
        <div className="toolbar" role="toolbar" aria-label="Formatting">
          <button type="button" title="Undo" aria-label="Undo" onClick={() => editor.chain().focus().undo().run()}>
            <UndoIcon />
          </button>
          <button type="button" title="Redo" aria-label="Redo" onClick={() => editor.chain().focus().redo().run()}>
            <RedoIcon />
          </button>
          <button type="button" title="Download PDF" aria-label="Download PDF" onClick={onExportPdf}>
            <PdfIcon />
          </button>
          <button type="button" title="Find" aria-label="Find" aria-pressed={findOpen} onClick={() => openFind(false)}>
            <SearchIcon />
          </button>
          <span className="sep" />
          <div className="style-picker">
            <button
              type="button"
              className="style-trigger"
              aria-label="Styles"
              aria-expanded={styleOpen}
              aria-haspopup="listbox"
              onClick={() => {
                setMenu(null);
                setStyleOpen((open) => !open);
              }}
            >
              <span>{heading}</span>
              <span className="chevron" aria-hidden="true" />
            </button>
            {styleOpen && (
              <div className="menu style-menu" role="listbox" aria-label="Paragraph styles">
                {TEXT_STYLES.map((style) => (
                  <button
                    key={style.id}
                    type="button"
                    role="option"
                    aria-selected={heading === style.label}
                    className={style.className}
                    onClick={() => {
                      style.apply(editor);
                      setStyleOpen(false);
                    }}
                  >
                    {heading === style.label ? <span className="tick">✓</span> : <span className="tick" />}
                    {style.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <span className="sep" />
          <button
            type="button"
            aria-pressed={editor.isActive("bold")}
            title="Bold"
            aria-label="Bold"
            onClick={() => editor.chain().focus().toggleBold().run()}
          >
            <b>B</b>
          </button>
          <button
            type="button"
            aria-pressed={editor.isActive("italic")}
            title="Italic"
            aria-label="Italic"
            onClick={() => editor.chain().focus().toggleItalic().run()}
          >
            <i>I</i>
          </button>
          <button
            type="button"
            aria-pressed={editor.isActive("underline")}
            title="Underline"
            aria-label="Underline"
            onClick={() => editor.chain().focus().toggleUnderline().run()}
          >
            <u>U</u>
          </button>
          <span className="sep" />
          <button
            type="button"
            aria-pressed={editor.isActive({ textAlign: "left" })}
            title="Align left"
            aria-label="Align left"
            onClick={() => editor.chain().focus().setTextAlign("left").run()}
          >
            <AlignLeftIcon />
          </button>
          <button
            type="button"
            aria-pressed={editor.isActive({ textAlign: "center" })}
            title="Align center"
            aria-label="Align center"
            onClick={() => editor.chain().focus().setTextAlign("center").run()}
          >
            <AlignCenterIcon />
          </button>
          <button
            type="button"
            aria-pressed={editor.isActive("bulletList")}
            title="Bulleted list"
            aria-label="Bulleted list"
            onClick={() => editor.chain().focus().toggleBulletList().run()}
          >
            <BulletIcon />
          </button>
          <button
            type="button"
            aria-pressed={editor.isActive("orderedList")}
            title="Numbered list"
            aria-label="Numbered list"
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
          >
            <NumberIcon />
          </button>
        </div>
      </div>
      )}

      {findOpen && (
        <FindBar
          query={findQuery}
          setQuery={setFindQuery}
          replacement={replacement}
          setReplacement={setReplacement}
          replaceMode={replaceMode}
          setReplaceMode={setReplaceMode}
          caseSensitive={caseSensitive}
          setCaseSensitive={setCaseSensitive}
          wholeWord={wholeWord}
          setWholeWord={setWholeWord}
          index={matchIndex}
          total={matchCount}
          onNext={goNext}
          onPrev={goPrev}
          onReplace={onReplaceOne}
          onReplaceAll={onReplaceAll}
          onClose={closeFind}
          inputRef={findInputRef}
        />
      )}

      <main className="stage">
        <article className={`page ${pageMode === "view" ? "is-viewing" : ""}`}>
          <EditorContent editor={editor} />
        </article>
      </main>

      {pwMode && (
        <PasswordModal
          mode={pwMode}
          error={error}
          onCancel={() => {
            setPwMode(null);
            setPendingOpen(null);
          }}
          onSubmit={handlePassword}
        />
      )}

      {filePicker && (
        <div className="modal-back" role="dialog" aria-modal="true">
          <div className="modal file-dialog">
            <h3>Open a document</h3>
            <p className="folder-path">{vault}</p>
            <div className="file-list">
              {files.length === 0 && <p style={{ padding: 16 }}>No files in this folder yet.</p>}
              {files.map((f) => (
                <button
                  key={f.filePath}
                  type="button"
                  className={`file-row ${filePath === f.filePath ? "active" : ""}`}
                  onClick={() => openFile(f.filePath, filePath === f.filePath ? password : null)}
                >
                  <span>
                    {f.name}
                    {f.encrypted ? "  · protected" : ""}
                  </span>
                  <span className="meta">{formatWhen(f.mtime)}</span>
                </button>
              ))}
            </div>
            <div className="row">
              <button type="button" onClick={() => setFilePicker(false)}>
                Cancel
              </button>
              <button type="button" className="primary" onClick={onOpenAnywhere}>
                Browse
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
