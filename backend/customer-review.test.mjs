import test from "node:test";
import assert from "node:assert/strict";
import prisma from "./dist/lib/prisma.js";
import { listPublic, save } from "./dist/controller/customer-review.controller.js";

function response() {
  return {
    code: 200, body: null,
    status(code) { this.code = code; return this; },
    set() { return this; },
    json(body) { this.body = body; return this; },
  };
}
const fail = (error) => { throw error; };

test("public reviews validate pagination and only query published reviews", async () => {
  const bad = response();
  await listPublic({ query: { page: "0" } }, bad, fail);
  assert.equal(bad.code, 400);
  const model = prisma.customerReview;
  const originalFind = model.findMany, originalCount = model.count;
  model.findMany = async (options) => {
    assert.deepEqual(options.where, { published: true, sampleKey: null });
    assert.equal(options.skip, 12);
    return [{ authorName: "Test reviewer" }];
  };
  model.count = async (options) => { assert.deepEqual(options.where, { published: true, sampleKey: null }); return 13; };
  try {
    const res = response();
    await listPublic({ query: { page: "2", limit: "12" } }, res, fail);
    assert.equal(res.body.total, 13);
    assert.equal(res.body.reviews.length, 1);
  } finally { model.findMany = originalFind; model.count = originalCount; }
});

test("review saving rejects invalid ratings and unsafe photo URLs", async () => {
  const valid = { authorName: "Test reviewer", body: "A sample review for testing.", rating: 5,
    photoUrl: null, productName: null, reviewedAt: "2026-12-24T12:00:00.000Z", published: false };
  for (const change of [{ rating: 6 }, { photoUrl: "javascript:alert(1)" }, { body: "" }]) {
    const res = response();
    await save({ body: { ...valid, ...change }, params: {} }, res, fail);
    assert.equal(res.code, 400);
  }
});
