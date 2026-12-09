/**
 * Turns an uploaded policy or procedure file into plain text so it can be
 * reviewed. Nothing is stored on the server.
 */
import mammoth from "mammoth";
import { NextRequest, NextResponse } from "next/server";
import { extractText, getDocumentProxy } from "unpdf";
import { MAX_DOC_CHARS } from "@/lib/policyReview";
import { sameOrigin } from "@/lib/server/anthropic";

export const maxDuration = 60;

const MAX_FILE = 4 * 1024 * 1024; // hosting request limit is 4.5 MB

const fail = (message: string, status: number) => NextResponse.json({ error: { message } }, { status });

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("This endpoint only accepts requests from the application.", 403);

  let file: File | null = null;
  try {
    const f = (await req.formData()).get("file");
    if (f instanceof File) file = f;
  } catch {
    /* handled below */
  }
  if (!file) return fail("No file was received.", 400);
  if (file.size > MAX_FILE) return fail("This file is larger than 4 MB. Paste the text instead, or split the document.", 413);

  const ext = file.name.toLowerCase().split(".").pop() ?? "";
  const bytes = new Uint8Array(await file.arrayBuffer());
  let text = "";
  try {
    if (ext === "pdf") {
      const pdf = await getDocumentProxy(bytes);
      text = (await extractText(pdf, { mergePages: true })).text;
    } else if (ext === "docx") {
      text = (await mammoth.extractRawText({ buffer: Buffer.from(bytes) })).value;
    } else if (ext === "txt" || ext === "md") {
      text = new TextDecoder().decode(bytes);
    } else {
      return fail("Use a PDF, Word (.docx) or text file. Older .doc files need to be saved as .docx first.", 415);
    }
  } catch {
    return fail("This file could not be read. It may be damaged or password-protected. Paste the text instead.", 422);
  }

  text = text.replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (text.length < 40) return fail("No text could be read from this file. If it is a scanned document, paste the text instead.", 422);

  const truncated = text.length > MAX_DOC_CHARS;
  return NextResponse.json({ text: truncated ? text.slice(0, MAX_DOC_CHARS) : text, chars: text.length, truncated });
}
