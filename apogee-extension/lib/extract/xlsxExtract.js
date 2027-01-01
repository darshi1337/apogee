import { UserFacingError } from "../util/userError.js";
import { MAX_EXTRACTED_TEXT_CHARS, truncateWithNote } from "./fileLimits.js";
import { createZipReader } from "./zipExtract.js";
import { parseXmlDocument } from "./xml.js";

function resolveWorkbookPath(target) {
  const cleanTarget = target.replace(/^\/+/, "");
  const parts = cleanTarget.startsWith("xl/") ? [] : ["xl"];

  for (const part of cleanTarget.split("/")) {
    if (part === "..") {
      if (!parts.length) return null;
      parts.pop();
    } else if (part && part !== ".") {
      parts.push(part);
    }
  }

  if (parts[0] !== "xl") return null;

  return parts.join("/");
}

function getCellText(cell, sharedStrings) {
  const type = cell.getAttribute("t");
  const value = cell.getElementsByTagName("v")[0]?.textContent || "";

  if (type === "s") {
    return sharedStrings[Number(value)] ?? "";
  }

  if (type === "inlineStr") {
    return Array.from(
      cell.getElementsByTagName("t"),
      (node) => node.textContent || "",
    ).join("");
  }

  if (type === "b") {
    return value === "1" ? "TRUE" : "FALSE";
  }

  return value;
}

function extractSharedStrings(xml, Parser) {
  if (!xml) return [];

  const document = parseXmlDocument(xml, "XLSX", Parser);

  return Array.from(document.getElementsByTagName("si"), (item) =>
    Array.from(
      item.getElementsByTagName("t"),
      (node) => node.textContent || "",
    ).join(""),
  );
}

function extractWorksheet(xml, sharedStrings, Parser) {
  const document = parseXmlDocument(xml, "XLSX", Parser);
  const rows = document.getElementsByTagName("row");
  const output = [];

  for (const row of rows) {
    const values = [];

    for (const cell of row.getElementsByTagName("c")) {
      const reference = cell.getAttribute("r") || "";
      const column = reference.match(/^[A-Z]+/i)?.[0] || "";
      const value = getCellText(cell, sharedStrings);

      if (column && value) {
        values.push(`${column}: ${value}`);
      }
    }

    if (values.length) output.push(values.join(" | "));
  }

  return output.join("\n");
}

export async function extractXlsxText(
  arrayBuffer,
  Parser = globalThis.DOMParser,
) {
  const zip = createZipReader(arrayBuffer);
  const workbookBytes = await zip.read("xl/workbook.xml");
  const relationshipsBytes = await zip.read("xl/_rels/workbook.xml.rels");

  if (!workbookBytes || !relationshipsBytes) {
    throw new UserFacingError("This is not a valid Excel XLSX file.");
  }

  const decoder = new TextDecoder();
  const workbook = parseXmlDocument(
    decoder.decode(workbookBytes),
    "XLSX",
    Parser,
  );
  const relationships = parseXmlDocument(
    decoder.decode(relationshipsBytes),
    "XLSX",
    Parser,
  );

  const sharedStringsBytes = await zip.read("xl/sharedStrings.xml");
  const sharedStrings = extractSharedStrings(
    sharedStringsBytes ? decoder.decode(sharedStringsBytes) : "",
    Parser,
  );

  const relationshipMap = new Map();

  for (const relationship of relationships.getElementsByTagName(
    "Relationship",
  )) {
    const id = relationship.getAttribute("Id");
    const target = relationship.getAttribute("Target");
    const type = relationship.getAttribute("Type") || "";

    if (id && target && type.endsWith("/worksheet")) {
      relationshipMap.set(id, resolveWorkbookPath(target));
    }
  }

  const sheets = workbook.getElementsByTagName("sheet");
  const output = [];
  let totalChars = 0;
  let cut = false;

  for (const sheet of sheets) {
    const name = sheet.getAttribute("name") || "Sheet";
    const relationshipId = sheet.getAttribute("r:id");
    const path = relationshipMap.get(relationshipId);

    if (!path) continue;
    if (totalChars >= MAX_EXTRACTED_TEXT_CHARS) {
      cut = true;
      break;
    }

    const sheetBytes = await zip.read(path);
    if (!sheetBytes) continue;

    const text = extractWorksheet(
      decoder.decode(sheetBytes),
      sharedStrings,
      Parser,
    );

    if (text) {
      const section = `${name}\n${text}`;
      output.push(section);
      totalChars += section.length + (output.length > 1 ? 2 : 0);
    }
  }

  if (!output.length) {
    throw new UserFacingError("This XLSX file contains no readable cell text.");
  }

  return truncateWithNote(
    output.join("\n\n"),
    MAX_EXTRACTED_TEXT_CHARS,
    "XLSX file",
    { cut },
  ).text;
}
