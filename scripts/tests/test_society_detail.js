const test = require("node:test");
const assert = require("node:assert/strict");

const SocietyDetail = require("../../js/society");

test("clampStat keeps values within 0 to 100", () => {
  assert.equal(SocietyDetail.clampStat(-10), 0);
  assert.equal(SocietyDetail.clampStat(42.4), 42);
  assert.equal(SocietyDetail.clampStat(150), 100);
});

test("clampStat rejects missing and non-numeric values", () => {
  assert.equal(SocietyDetail.clampStat(undefined), 0);
  assert.equal(SocietyDetail.clampStat("not-a-number"), 0);
  assert.equal(SocietyDetail.clampStat(Infinity), 0);
});

test("escapeHtml neutralizes markup", () => {
  assert.equal(
    SocietyDetail.escapeHtml('<img src=x onerror="alert(1)">'),
    "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;",
  );
});

test("getSafeUrl allows only HTTP and HTTPS links", () => {
  assert.equal(
    SocietyDetail.getSafeUrl("https://example.com/profile"),
    "https://example.com/profile",
  );
  assert.equal(SocietyDetail.getSafeUrl("javascript:alert(1)"), null);
});

test("findSociety supports IDs and Dex numbers", () => {
  const societies = [
    { id: "001", dexNumber: "#001", name: "First" },
    { id: "002", dexNumber: "#002", name: "Second" },
  ];

  assert.equal(SocietyDetail.findSociety(societies, "002").name, "Second");
  assert.equal(SocietyDetail.findSociety(societies, "#001").name, "First");
  assert.equal(SocietyDetail.findSociety(societies, "missing"), null);
});
