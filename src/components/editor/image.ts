import type { Editor } from "@tiptap/core";
import Image from "@tiptap/extension-image";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";

/**
 * Pictures pasted into an email, by the address they'll have once uploaded → the copy already in
 * this browser (a blob: URL). The text keeps the server address, but the screen keeps showing the
 * local copy: swapping one for the other otherwise drew a new, empty picture that downloaded the
 * whole file again, and the text below it jumped up and back down for as long as that took.
 */
const localCopies = new Map<string, string>();

export function showLocally(src: string, local: string) {
  localCopies.set(src, local);
}

export function forgetLocal(src: string) {
  localCopies.delete(src);
}

/** The composer's pictures: drawn from the local copy when there is one, decoded off the main thread. */
export const ComposerImage = Image.extend({
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement("img");
      dom.decoding = "async";
      let shown: string | null = null;
      const draw = (attrs: Record<string, unknown>) => {
        const src = String(attrs.src ?? "");
        const url = localCopies.get(src) ?? src;
        if (url !== shown) dom.src = shown = url;
        for (const key of ["alt", "title", "width", "height"]) {
          const value = attrs[key];
          if (value == null) dom.removeAttribute(key);
          else dom.setAttribute(key, String(value));
        }
      };
      draw(node.attrs);
      return {
        dom,
        update: (next) => {
          if (next.type !== node.type) return false;
          draw(next.attrs);
          return true;
        },
      };
    };
  },
});

/**
 * Puts a picture in at the cursor and the cursor on the line after it. Inserting leaves the picture
 * selected, and the next key typed would replace it: the picture vanished as soon as you went on writing.
 */
export function insertImage(editor: Editor, src: string, alt: string) {
  editor
    .chain()
    .focus()
    .setImage({ src, alt })
    .command(({ tr }) => {
      const { selection } = tr;
      if (!(selection instanceof NodeSelection) || selection.node.type.name !== "image") return true;
      const after = selection.to;
      if (!tr.doc.resolve(after).nodeAfter?.isTextblock) tr.insert(after, editor.schema.nodes.paragraph.create());
      tr.setSelection(TextSelection.near(tr.doc.resolve(after + 1)));
      return true;
    })
    .run();
}
