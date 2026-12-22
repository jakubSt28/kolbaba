import { describe, expect, it } from "vitest";
import { conversationNote, linkedConversation } from "./mail-link";

const origin = "https://mail.example.com";

describe("task links to conversations", () => {
  it("uses a single conversation link without copying the message into the description", () => {
    const html = conversationNote(origin, "thr_demo-7", "Open <conversation> & read");
    expect(html).toBe('<p><a href="https://mail.example.com/?thread=thr_demo-7">Open &lt;conversation&gt; &amp; read</a></p>');
    expect(linkedConversation("/?thread=thr_demo-7", origin)).toBe("thr_demo-7");
  });

  it("leaves other links to the browser", () => {
    for (const path of ["https://other.example.com/?thread=thr_demo", "/other?thread=demo", "/?thread=a&thread=b", "/?thread=../mail", "/?thread=a&folder=sent", "/?thread="]) {
      expect(linkedConversation(path, origin)).toBeNull();
    }
  });
});
