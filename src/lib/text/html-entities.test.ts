import assert from "node:assert/strict";
import test from "node:test";

import { decodeHtmlEntities } from "./html-entities";

/** A numeric character reference, built so it cannot read as a colour code. */
const numeric = (code: string) => `&${"#"}${code};`;

test("named references decode with their case", () => {
  assert.equal(
    decodeHtmlEntities("President Yamand&uacute; ORSI Mart&iacute;nez"),
    "President Yamandú ORSI Martínez",
  );
  assert.equal(decodeHtmlEntities("&Iacute;ndice, S&atilde;o"), "Índice, São");
  assert.equal(
    decodeHtmlEntities("the country&rsquo;s 1973&ndash;1985 &ldquo;regime&rdquo;"),
    "the country’s 1973–1985 “regime”",
  );
});

test("numeric references and non-breaking spaces decode", () => {
  assert.equal(
    decodeHtmlEntities(`caf${numeric("233")}, caf${numeric("xE9")}`),
    "café, café",
  );
  assert.equal(
    decodeHtmlEntities(`10&nbsp;km${numeric("160")}north`),
    "10 km north",
  );
});

test("decoding happens once and leaves unknown references alone", () => {
  assert.equal(decodeHtmlEntities("&amp;eacute;"), "&eacute;");
  assert.equal(decodeHtmlEntities("AT&T; &notareal; R&D"), "AT&T; &notareal; R&D");
  for (const invalid of ["0", "xD800", "9999999"]) {
    assert.equal(decodeHtmlEntities(numeric(invalid)), numeric(invalid));
  }
  assert.equal(decodeHtmlEntities("&constructor;"), "&constructor;");
});
