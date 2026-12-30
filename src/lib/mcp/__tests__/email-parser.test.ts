import { describe, expect, it } from "vitest";
import { simpleParseEmail } from "@/lib/mcp/email-parser";

describe("simpleParseEmail", () => {
  it("extracts text and html from a multipart/alternative message", () => {
    const source =
      'Content-Type: multipart/alternative; boundary="B"\r\n\r\n' +
      "--B\r\n" +
      "Content-Type: text/plain\r\n\r\n" +
      "plain body\r\n" +
      "--B\r\n" +
      "Content-Type: text/html\r\n\r\n" +
      "<p>html body</p>\r\n" +
      "--B--";

    expect(simpleParseEmail(source)).toEqual({
      text: "plain body",
      html: "<p>html body</p>",
    });
  });

  it("decodes base64 transfer-encoded parts", () => {
    const body = Buffer.from("decoded body", "utf-8").toString("base64");
    const source =
      'Content-Type: multipart/mixed; boundary="B"\r\n\r\n' +
      "--B\r\n" +
      "Content-Type: text/plain\r\n" +
      "Content-Transfer-Encoding: base64\r\n\r\n" +
      body +
      "\r\n" +
      "--B--";

    expect(simpleParseEmail(source).text).toBe("decoded body");
  });

  it("decodes quoted-printable transfer-encoded parts", () => {
    const source =
      'Content-Type: multipart/mixed; boundary="B"\r\n\r\n' +
      "--B\r\n" +
      "Content-Type: text/plain\r\n" +
      "Content-Transfer-Encoding: quoted-printable\r\n\r\n" +
      "caf=C3=A9\r\n" +
      "--B--";

    // =C3=A9 is the UTF-8 encoding of é — decode bytes via the charset,
    // not byte-by-byte into code points (which yielded "cafÃ©").
    expect(simpleParseEmail(source).text).toBe("café");
  });

  it("parses a single-part text/plain message", () => {
    const source = "Content-Type: text/plain\r\n\r\nhello world";
    expect(simpleParseEmail(source)).toEqual({ text: "hello world", html: "" });
  });

  it("parses a single-part text/html message, deriving text via stripHtml", () => {
    const source = "Content-Type: text/html\r\n\r\n<p>hi</p>";
    expect(simpleParseEmail(source)).toEqual({ text: "hi", html: "<p>hi</p>" });
  });

  it("falls back to text/plain when Content-Type is absent", () => {
    const source = "\r\n\r\nno headers here";
    expect(simpleParseEmail(source).text).toBe("no headers here");
  });

  it("derives text from html via stripHtml when only html is present", () => {
    const source =
      'Content-Type: multipart/alternative; boundary="B"\r\n\r\n' +
      "--B\r\n" +
      "Content-Type: text/html\r\n\r\n" +
      "<p>Hello&nbsp;&amp;&lt;World&gt;</p>" +
      "\r\n--B--";

    expect(simpleParseEmail(source)).toEqual({
      text: "Hello &<World>",
      html: "<p>Hello&nbsp;&amp;&lt;World&gt;</p>",
    });
  });

  it("decodes quoted-printable using the part's declared charset", () => {
    const source =
      'Content-Type: multipart/mixed; boundary="B"\r\n\r\n' +
      "--B\r\n" +
      "Content-Type: text/plain; charset=iso-8859-1\r\n" +
      "Content-Transfer-Encoding: quoted-printable\r\n\r\n" +
      "caf=E9 \r\n" +
      "--B--";

    expect(simpleParseEmail(source).text).toBe("café");
  });

  it("decodes base64 using the part's declared charset", () => {
    // "café" in iso-8859-1 is 63 61 66 E9 — not valid UTF-8.
    const body = Buffer.from([0x63, 0x61, 0x66, 0xe9]).toString("base64");
    const source =
      'Content-Type: multipart/mixed; boundary="B"\r\n\r\n' +
      "--B\r\n" +
      'Content-Type: text/plain; charset="iso-8859-1"\r\n' +
      "Content-Transfer-Encoding: base64\r\n\r\n" +
      body +
      "\r\n" +
      "--B--";

    expect(simpleParseEmail(source).text).toBe("café");
  });

  it("decodes a single-part quoted-printable message as UTF-8 by default", () => {
    const source =
      "Content-Type: text/plain; charset=utf-8\r\n" +
      "Content-Transfer-Encoding: quoted-printable\r\n\r\n" +
      "Gr=C3=BC=C3=9Fe =E2=80=94 caf=C3=A9";

    expect(simpleParseEmail(source).text).toBe("Grüße — café");
  });

  it("falls back to UTF-8 for an unknown charset label", () => {
    const source =
      "Content-Type: text/plain; charset=x-no-such-charset\r\n" +
      "Content-Transfer-Encoding: quoted-printable\r\n\r\n" +
      "caf=C3=A9";

    expect(simpleParseEmail(source).text).toBe("café");
  });
});
