import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

export const searchKey = new PluginKey("searchHighlight");

function isWordChar(ch) {
  return /[\p{L}\p{N}_]/u.test(ch);
}

export function collectMatches(doc, query, { caseSensitive, wholeWord } = {}) {
  const matches = [];
  if (!query) return matches;
  const needle = caseSensitive ? query : query.toLowerCase();

  doc.descendants((node, pos) => {
    if (!node.isText) return;
    const hay = caseSensitive ? node.text : node.text.toLowerCase();
    let from = 0;
    while (from <= hay.length - needle.length) {
      const idx = hay.indexOf(needle, from);
      if (idx === -1) break;
      const start = pos + idx;
      const end = start + query.length;
      if (wholeWord) {
        const before = idx > 0 ? node.text[idx - 1] : "";
        const after = idx + query.length < node.text.length ? node.text[idx + query.length] : "";
        const leftOk = !before || !isWordChar(before);
        const rightOk = !after || !isWordChar(after);
        if (!leftOk || !rightOk) {
          from = idx + 1;
          continue;
        }
      }
      matches.push({ from: start, to: end });
      from = idx + Math.max(1, needle.length);
    }
  });
  return matches;
}

export const SearchHighlight = Extension.create({
  name: "searchHighlight",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: searchKey,
        state: {
          init() {
            return DecorationSet.empty;
          },
          apply(tr, old) {
            const next = tr.getMeta(searchKey);
            if (next) return next;
            if (tr.docChanged) return old.map(tr.mapping, tr.doc);
            return old;
          },
        },
        props: {
          decorations(state) {
            return this.getState(state);
          },
        },
      }),
    ];
  },
});

export function paintMatches(editor, matches, currentIndex) {
  if (!editor) return;
  const decorations = matches.map((m, i) =>
    Decoration.inline(m.from, m.to, {
      class: i === currentIndex ? "search-current" : "search-match",
    })
  );
  const set = DecorationSet.create(editor.state.doc, decorations);
  editor.view.dispatch(editor.state.tr.setMeta(searchKey, set));
}

export function clearMatches(editor) {
  if (!editor) return;
  editor.view.dispatch(editor.state.tr.setMeta(searchKey, DecorationSet.empty));
}

export function jumpToMatch(editor, match) {
  if (!editor || !match) return;
  editor.chain().focus().setTextSelection({ from: match.from, to: match.to }).scrollIntoView().run();
}

export function replaceMatch(editor, match, replacement) {
  if (!editor || !match) return;
  editor
    .chain()
    .focus()
    .setTextSelection({ from: match.from, to: match.to })
    .insertContent(replacement)
    .run();
}

export function replaceAllMatches(editor, matches, replacement) {
  if (!editor || !matches.length) return;
  let chain = editor.chain().focus();
  for (let i = matches.length - 1; i >= 0; i -= 1) {
    const m = matches[i];
    chain = chain.setTextSelection({ from: m.from, to: m.to }).insertContent(replacement);
  }
  chain.run();
}
