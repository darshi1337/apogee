import { UserFacingError } from "../util/userError.js";

export function parseXmlDocument(
  source,
  label = "document",
  Parser = globalThis.DOMParser,
) {
  if (typeof source !== "string" || !source.trim()) {
    throw new UserFacingError(`This ${label} file is corrupt or empty.`);
  }

  if (/<!DOCTYPE|<!ENTITY/i.test(source)) {
    throw new UserFacingError(`This ${label} file contains unsupported XML.`);
  }

  if (typeof Parser !== "function") {
    throw new UserFacingError(
      "XML parsing is unavailable in this environment.",
    );
  }

  const document = new Parser().parseFromString(source, "application/xml");

  if (
    !document.documentElement ||
    document.getElementsByTagName("parsererror").length > 0
  ) {
    throw new UserFacingError(`This ${label} file contains invalid XML.`);
  }

  return document;
}
