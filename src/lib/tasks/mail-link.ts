/** Only links into this installation can switch the current window to a conversation. */
export function linkedConversation(href: string, origin: string) {
  const url = URL.canParse(href, origin) ? new URL(href, origin) : null;
  if (!url || url.origin !== origin || url.pathname !== "/" || url.hash || url.searchParams.size !== 1) return null;
  const id = url.searchParams.get("thread");
  return id && /^[\w-]{1,64}$/.test(id) ? id : null;
}

/** The description carries the same link as a notification, with no email content. */
export function conversationNote(origin: string, threadId: string, label: string) {
  const url = new URL("/", origin);
  url.searchParams.set("thread", threadId);
  const text = label.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return `<p><a href="${url.href}">${text}</a></p>`;
}
