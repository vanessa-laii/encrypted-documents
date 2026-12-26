import { useState } from "react";

export const MIN_PASSWORD_LEN = 4;

const copy = {
  unlock: {
    title: "Protected document",
    body: "Enter the password to open this file.",
    confirm: false,
    action: "Open",
  },
  set: {
    title: "Protect with password",
    body: "Use at least 4 characters. Saved as an encrypted .edoc file. Microsoft Word cannot open .edoc files.",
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

export function isUsablePassword(value) {
  return typeof value === "string" && value.length >= MIN_PASSWORD_LEN && value.trim().length > 0;
}

function PasswordField({ id, label, value, onChange, autoFocus, large, show, onToggleShow }) {
  return (
    <div className="pw-field">
      <label htmlFor={id}>{label}</label>
      <div className="pw-wrap">
        <input
          id={id}
          type={show ? "text" : "password"}
          autoFocus={autoFocus}
          autoComplete="off"
          spellCheck="false"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={large ? "pw-large" : ""}
        />
        <button type="button" className="pw-toggle" onClick={onToggleShow} aria-pressed={show}>
          {show ? "Hide" : "Show"}
        </button>
      </div>
    </div>
  );
}

export default function PasswordModal({ mode, error, onCancel, onSubmit }) {
  const [value, setValue] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [large, setLarge] = useState(false);
  const meta = copy[mode] || copy.set;

  return (
    <div className="modal-back" role="dialog" aria-modal="true">
      <form
        className={`modal ${large ? "modal-large-pw" : ""}`}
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
            <PasswordField
              id="pw"
              label="Password"
              value={value}
              onChange={setValue}
              autoFocus
              large={large}
              show={show}
              onToggleShow={() => setShow((s) => !s)}
            />
            <div className="pw-options">
              <label>
                <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
                Show password
              </label>
              <label>
                <input type="checkbox" checked={large} onChange={(e) => setLarge(e.target.checked)} />
                Larger text
              </label>
            </div>
          </>
        )}
        {meta.confirm && (
          <PasswordField
            id="pw2"
            label="Confirm"
            value={confirm}
            onChange={setConfirm}
            large={large}
            show={show}
            onToggleShow={() => setShow((s) => !s)}
          />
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
