import { stripHtml } from "@/lib/mcp/gmail";

/**
 * Simple email source parser to extract text and HTML parts
 * from raw MIME email source without heavy dependencies.
 */
export function simpleParseEmail(source: string): {
  text: string;
  html: string;
} {
  let text = "";
  let html = "";

  // Check if it's a multipart message
  const contentTypeMatch = source.match(
    /Content-Type:\s*multipart\/[^;]+;\s*boundary="?([^\s"]+)"?/i
  );

  if (contentTypeMatch) {
    const boundary = contentTypeMatch[1];
    const parts = source.split(`--${boundary}`);

    for (const part of parts) {
      if (part.trim() === "--" || part.trim() === "") continue;

      const partContentType =
        part.match(/Content-Type:\s*([^\s;]+)/i)?.[1] || "";
      const transferEncoding =
        part.match(/Content-Transfer-Encoding:\s*(\S+)/i)?.[1] || "";

      // Split headers from body (double newline)
      const bodyStart =
        part.indexOf("\r\n\r\n") !== -1
          ? part.indexOf("\r\n\r\n") + 4
          : part.indexOf("\n\n") + 2;
      if (bodyStart < 2) continue;
      let body = part.slice(bodyStart).trim();
      body = decodeTransferEncoding(body, transferEncoding, part.slice(0, bodyStart));

      if (partContentType.toLowerCase() === "text/plain" && !text) {
        text = body;
      } else if (partContentType.toLowerCase() === "text/html" && !html) {
        html = body;
      }
    }
  } else {
    // Single-part message
    const contentType =
      source.match(/Content-Type:\s*([^\s;]+)/i)?.[1] || "text/plain";
    const transferEncoding =
      source.match(/Content-Transfer-Encoding:\s*(\S+)/i)?.[1] || "";

    const bodyStart =
      source.indexOf("\r\n\r\n") !== -1
        ? source.indexOf("\r\n\r\n") + 4
        : source.indexOf("\n\n") + 2;
    let body = bodyStart >= 2 ? source.slice(bodyStart).trim() : source;
    body = decodeTransferEncoding(
      body,
      transferEncoding,
      bodyStart >= 2 ? source.slice(0, bodyStart) : ""
    );

    if (contentType.toLowerCase() === "text/html") {
      html = body;
    } else {
      text = body;
    }
  }

  // If we only have HTML, strip tags to create text version
  if (!text && html) {
    text = stripHtml(html);
  }

  return { text, html };
}

/**
 * Decode a base64 / quoted-printable body to text.
 *
 * Both encodings carry *bytes* in the part's declared charset, so decoding
 * must go bytes -> charset, not byte -> code point: `caf=C3=A9` is the UTF-8
 * encoding of "café", and mapping each byte with String.fromCharCode yields
 * the mojibake "cafÃ©". Likewise a base64 part declared
 * `charset=iso-8859-1` is not UTF-8. Unknown/missing charsets fall back to
 * UTF-8; other transfer encodings (7bit/8bit/binary) are returned as-is.
 */
function decodeTransferEncoding(
  body: string,
  transferEncoding: string,
  headers: string
): string {
  const encoding = transferEncoding.toLowerCase();
  if (encoding !== "base64" && encoding !== "quoted-printable") return body;

  const bytes =
    encoding === "base64"
      ? Buffer.from(body.replace(/\s/g, ""), "base64")
      : quotedPrintableBytes(body);
  return decodeBytes(bytes, charsetOf(headers));
}

function charsetOf(headers: string): string {
  // Only look at the Content-Type header (including folded continuations),
  // so a `charset=` appearing in some other header or the body can't win.
  const contentType = headers.match(
    /Content-Type:[^\r\n]*(?:\r?\n[ \t][^\r\n]*)*/i
  )?.[0];
  return (
    contentType?.match(/charset\s*=\s*"?([^"\s;]+)"?/i)?.[1] ?? "utf-8"
  );
}

function decodeBytes(bytes: Uint8Array, charset: string): string {
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    // Unknown charset label — UTF-8 is the least surprising fallback.
    return new TextDecoder("utf-8").decode(bytes);
  }
}

function quotedPrintableBytes(input: string): Uint8Array {
  const withoutSoftBreaks = input.replace(/=\r?\n/g, "");
  const bytes: number[] = [];
  for (let i = 0; i < withoutSoftBreaks.length; i++) {
    const hex = withoutSoftBreaks.slice(i + 1, i + 3);
    if (withoutSoftBreaks[i] === "=" && /^[0-9A-Fa-f]{2}$/.test(hex)) {
      bytes.push(parseInt(hex, 16));
      i += 2;
    } else {
      // Literal characters are ASCII in valid quoted-printable; encode any
      // stray non-ASCII as UTF-8 so it survives the charset decode.
      bytes.push(...Buffer.from(withoutSoftBreaks[i], "utf-8"));
    }
  }
  return Uint8Array.from(bytes);
}
