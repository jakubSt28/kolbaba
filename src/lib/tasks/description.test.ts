import { expect, it } from "vitest";
import { descriptionHtml, moveToDescription } from "./description";

it("suggests a shorter title but keeps all the text and existing description", () => {
  const title = "Check the schedule. " + "Long message ".repeat(50);
  const result = moveToDescription(title, "Earlier note");
  expect(result.description).toBe("Earlier note\n" + title);
  expect(result.text.length).toBeLessThanOrEqual(81);
  expect(result.text).toMatch(/^Check the schedule.*…$/);
  expect(moveToDescription("🌱".repeat(300)).text).toBe("🌱".repeat(80) + "…");
});

it("treats a pasted description as plain text with line breaks", () => {
  expect(descriptionHtml("A & B\r\n<test>")).toBe("<p>A &amp; B<br>&lt;test&gt;</p>");
  expect(descriptionHtml(" ")).toBe("");
});
