export default function FindBar({
  query,
  setQuery,
  replacement,
  setReplacement,
  replaceMode,
  setReplaceMode,
  caseSensitive,
  setCaseSensitive,
  wholeWord,
  setWholeWord,
  index,
  total,
  onNext,
  onPrev,
  onReplace,
  onReplaceAll,
  onClose,
  inputRef,
}) {
  return (
    <div className="find-bar" role="search" aria-label="Find in document">
      <div className="find-row">
        <label className="find-label" htmlFor="find-query">
          Find
        </label>
        <input
          id="find-query"
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && e.shiftKey) {
              e.preventDefault();
              onPrev();
            } else if (e.key === "Enter") {
              e.preventDefault();
              onNext();
            } else if (e.key === "Escape") {
              e.preventDefault();
              onClose();
            }
          }}
          placeholder="Search this document"
          autoComplete="off"
        />
        <span className="find-count" aria-live="polite">
          {query ? (total ? `${index + 1} of ${total}` : "No matches") : ""}
        </span>
        <button type="button" onClick={onPrev} disabled={!total} aria-label="Previous match">
          Previous
        </button>
        <button type="button" onClick={onNext} disabled={!total} aria-label="Next match">
          Next
        </button>
        <button
          type="button"
          className={replaceMode ? "is-on" : ""}
          onClick={() => setReplaceMode(!replaceMode)}
        >
          Replace
        </button>
        <button type="button" onClick={onClose} aria-label="Close find">
          Close
        </button>
      </div>
      {replaceMode && (
        <div className="find-row">
          <label className="find-label" htmlFor="find-replace">
            Replace with
          </label>
          <input
            id="find-replace"
            type="text"
            value={replacement}
            onChange={(e) => setReplacement(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onReplace();
              } else if (e.key === "Escape") {
                e.preventDefault();
                onClose();
              }
            }}
            placeholder="New text"
          />
          <button type="button" onClick={onReplace} disabled={!total}>
            Replace
          </button>
          <button type="button" onClick={onReplaceAll} disabled={!total}>
            Replace all
          </button>
        </div>
      )}
      <div className="find-row find-options">
        <label>
          <input
            type="checkbox"
            checked={caseSensitive}
            onChange={(e) => setCaseSensitive(e.target.checked)}
          />
          Match case
        </label>
        <label>
          <input
            type="checkbox"
            checked={wholeWord}
            onChange={(e) => setWholeWord(e.target.checked)}
          />
          Whole word
        </label>
      </div>
    </div>
  );
}
