import { useState } from "react";

const copy = {
  unlock: {
    title: "Protected document",
    body: "Enter the password to open this file.",
    confirm: false,
    action: "Open",
  },
  set: {
    title: "Protect with password",
    body: "Optional. Saved as an encrypted .edoc file. Microsoft Word cannot open .edoc files.",
    confirm: true,
    action: "Protect",
  },
  save: {
    title: "Password required",
    body: "This document is protected. Enter the password to save.",
    confirm: true,
    action: "Save",
  },
  remove: {
    title: "Remove password?",
    body: "The next save will be a normal Word .docx with no encryption.",
    confirm: false,
    action: "Remove",
  },
};

export default function PasswordModal({ mode, error, onCancel, onSubmit }) {
  const [value, setValue] = useState("");
  const [confirm, setConfirm] = useState("");
  const meta = copy[mode] || copy.set;

  return (
    <div className="modal-back" role="dialog" aria-modal="true">
      <form
        className="modal"
        onSubmit={(e) => {
          e.preventDefault();
          if (mode === "remove") onSubmit("");
          else onSubmit(value, meta.confirm ? confirm : undefined);
        }}
      >
        <h3>{meta.title}</h3>
        <p>{meta.body}</p>
        {mode !== "remove" && (
          <>
            <label htmlFor="pw">Password</label>
            <input
              id="pw"
              type="password"
              autoFocus
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </>
        )}
        {meta.confirm && (
          <>
            <label htmlFor="pw2">Confirm</label>
            <input
              id="pw2"
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </>
        )}
        {error ? <p className="error">{error}</p> : null}
        <div className="row">
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="primary">
            {meta.action}
          </button>
        </div>
      </form>
    </div>
  );
}
