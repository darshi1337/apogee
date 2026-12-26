import test from "node:test";
import assert from "node:assert/strict";
import { DOMParser } from "linkedom";
import { parseXmlDocument } from "../../lib/extract/xml.js";

test("parses valid XML", () => {
  const document = parseXmlDocument(
    "<root><item>Hello</item></root>",
    "test",
    DOMParser,
  );

  assert.equal(
    document.getElementsByTagName("item")[0].textContent,
    "Hello",
  );
});

test("rejects empty XML", () => {
  assert.throws(
    () => parseXmlDocument("", "test", DOMParser),
    /corrupt or empty/,
  );
});

test("rejects XML with DOCTYPE", () => {
  assert.throws(
    () => parseXmlDocument(
      '<!DOCTYPE root><root>Hello</root>',
      "test",
      DOMParser,
    ),
    /unsupported XML/,
  );
});

test("rejects XML with ENTITY", () => {
  assert.throws(
    () => parseXmlDocument(
      '<!ENTITY example "Hello"><root>&example;</root>',
      "test",
      DOMParser,
    ),
    /unsupported XML/,
  );
});

test("rejects malformed XML", () => {
  class InvalidParser {
    parseFromString() {
      return new DOMParser().parseFromString(
        "<parsererror>Invalid XML</parsererror>",
        "application/xml",
      );
    }
  }

  assert.throws(
    () => parseXmlDocument("<root>", "test", InvalidParser),
    /invalid XML/,
  );
});

test("rejects when XML parsing is unavailable", () => {
  assert.throws(
    () => parseXmlDocument("<root/>", "test", null),
    /unavailable/,
  );
});