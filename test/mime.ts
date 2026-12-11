import type { MessageStructureObject } from "imapflow";

/** A part of a made-up email: content (already encoded as `encoding` says), or a multipart around more parts. */
export type MimeSpec =
  | { type: string; body: string; encoding?: string; disposition?: string; filename?: string; cid?: string }
  | { type: string; parts: MimeSpec[] };

export interface BuiltMime {
  /** The whole message, as FETCH BODY[] gives it. */
  source: Buffer;
  /** BODYSTRUCTURE, as imapflow parses it. */
  structure: MessageStructureObject;
  /** Each part's headers (`n.MIME`) and content (`n`), as FETCH BODY[n.MIME] and BODY[n] give them. */
  parts: Map<string, Buffer>;
}

/** An email built from parts, with what an IMAP server would say about it, for tests of fetching by part. */
export function buildMime(root: MimeSpec, headers: string[] = []): BuiltMime {
  const parts = new Map<string, Buffer>();
  let boundaries = 0;
  const build = (spec: MimeSpec, part: string | undefined, top: string[]): { raw: string; structure: MessageStructureObject } => {
    if ("parts" in spec) {
      const boundary = `part-boundary-${++boundaries}`;
      const children = spec.parts.map((child, i) => build(child, part ? `${part}.${i + 1}` : String(i + 1), []));
      const head = [...top, `Content-Type: ${spec.type}; boundary="${boundary}"`].join("\r\n");
      return {
        raw: `${head}\r\n\r\n${children.map((c) => `--${boundary}\r\n${c.raw}\r\n`).join("")}--${boundary}--\r\n`,
        structure: { ...(part ? { part } : {}), type: spec.type, parameters: { boundary }, childNodes: children.map((c) => c.structure) },
      };
    }
    const own = [
      `Content-Type: ${spec.type}${spec.type.startsWith("text/") ? "; charset=utf-8" : ""}${spec.filename ? `; name="${spec.filename}"` : ""}`,
      ...(spec.encoding ? [`Content-Transfer-Encoding: ${spec.encoding}`] : []),
      ...(spec.disposition ? [`Content-Disposition: ${spec.disposition}${spec.filename ? `; filename="${spec.filename}"` : ""}`] : []),
      ...(spec.cid ? [`Content-ID: <${spec.cid}>`] : []),
    ].join("\r\n");
    const id = part ?? "1";
    parts.set(`${id}.MIME`, Buffer.from(`${own}\r\n\r\n`));
    parts.set(id, Buffer.from(spec.body));
    return {
      raw: `${[...top, own].join("\r\n")}\r\n\r\n${spec.body}`,
      structure: {
        ...(part ? { part } : {}),
        type: spec.type,
        encoding: spec.encoding ?? "7bit",
        size: spec.body.length,
        ...(spec.type.startsWith("text/") ? { parameters: { charset: "utf-8" } } : {}),
        ...(spec.disposition ? { disposition: spec.disposition } : {}),
        ...(spec.filename ? { dispositionParameters: { filename: spec.filename } } : {}),
        ...(spec.cid ? { id: `<${spec.cid}>` } : {}),
      },
    };
  };
  const built = build(root, undefined, ["From: Jana Testová <jana@example.com>", "Subject: Smlouva", "MIME-Version: 1.0", ...headers]);
  return { source: Buffer.from(built.raw), structure: built.structure, parts };
}

/** Text in base64, wrapped as mailers do. */
export function base64(content: string | Buffer): string {
  return (Buffer.isBuffer(content) ? content : Buffer.from(content)).toString("base64").replace(/.{76}/g, "$&\r\n");
}

/**
 * An email with an invitation and a big attachment, laid out as Google Calendar sends one: text, HTML
 * with an inline logo, the invitation, then a 300 KB PDF and the same invitation as a file.
 */
export function bigInvitation(): BuiltMime {
  const ics = ["BEGIN:VCALENDAR", "METHOD:REQUEST", "BEGIN:VEVENT", "UID:podpis-smlouvy@example.com", "DTSTART:20261215T090000Z", "DTEND:20261215T100000Z", "SUMMARY:Podpis smlouvy", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  return buildMime({
    type: "multipart/mixed",
    parts: [
      {
        type: "multipart/alternative",
        parts: [
          { type: "text/plain", encoding: "quoted-printable", body: "Ahoj, pos=C3=ADl=C3=A1m smlouvu k podpisu." },
          {
            type: "multipart/related",
            parts: [
              { type: "text/html", encoding: "base64", body: base64('<p>Ahoj, <b>posílám</b> smlouvu k podpisu.</p><img src="cid:logo@example.com">') },
              { type: "image/png", encoding: "base64", disposition: "inline", cid: "logo@example.com", body: base64(Buffer.alloc(40, 1)) },
            ],
          },
          { type: "text/calendar", encoding: "base64", body: base64(ics) },
        ],
      },
      { type: "application/pdf", encoding: "base64", disposition: "attachment", filename: "smlouva.pdf", body: base64(Buffer.alloc(300_000, 7)) },
      { type: "application/ics", encoding: "base64", disposition: "attachment", filename: "invite.ics", body: base64(ics) },
    ],
  });
}
