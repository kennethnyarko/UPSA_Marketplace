import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeStudentEmail } from "../../src/services/auth/index.js";

const valid = [
  ["exact domain", "synthetic01@upsamail.edu.gh", "synthetic01@upsamail.edu.gh"],
  ["mixed case domain", "Synthetic02@UPSAmail.EDU.GH", "Synthetic02@upsamail.edu.gh"],
  ["outer whitespace", " \tsynthetic03@upsamail.edu.gh\n", "synthetic03@upsamail.edu.gh"],
  ["no assumed index format", "demo.student+test@upsamail.edu.gh", "demo.student+test@upsamail.edu.gh"],
];

for (const [name, input, expected] of valid) {
  test("Accept " + name, () => {
    assert.equal(normalizeStudentEmail(input), expected);
    assert.equal(normalizeStudentEmail(expected), expected);
  });
}

const invalid = [
  ["missing input", undefined],
  ["null input", null],
  ["non-string input", 123],
  ["empty input", ""],
  ["only whitespace", "   "],
  ["missing local part", "@upsamail.edu.gh"],
  ["missing domain", "demo@"],
  ["missing separator", "demoupsamail.edu.gh"],
  ["multiple separators", "demo@other@upsamail.edu.gh"],
  ["internal space", "demo user@upsamail.edu.gh"],
  ["embedded newline", "demo\nuser@upsamail.edu.gh"],
  ["leading dot", ".demo@upsamail.edu.gh"],
  ["trailing dot", "demo.@upsamail.edu.gh"],
  ["consecutive dots", "demo..user@upsamail.edu.gh"],
  ["invalid punctuation", "demo<user>@upsamail.edu.gh"],
  ["Gmail", "demo@gmail.com"],
  ["Yahoo", "demo@yahoo.com"],
  ["subdomain", "demo@sub.upsamail.edu.gh"],
  ["extra suffix", "demo@upsamail.edu.gh.fake.com"],
  ["extra prefix", "demo@fakeupsamail.edu.gh"],
  ["trailing domain dot", "demo@upsamail.edu.gh."],
];

for (const [name, input] of invalid) {
  test("Reject " + name, () => {
    assert.equal(normalizeStudentEmail(input), null);
  });
}
