import { test } from "node:test";
import assert from "node:assert/strict";
import { maintain } from "../../functions/src/verification/index.js";

test("Maintenance signals queue failure without exposing records and still checks audit expiry", async () => {
  const events = [];
  const logger = { error: (...args) => events.push(args) };
  const queues = [];
  let offline = true;
  const db = { collection: name => ({ where: () => ({
    async get() {
      queues.push(name);
      if (offline && name === "verification") throw Error("sensitive synthetic detail");
      return { docs: [] };
    },
  }) }) };
  await assert.rejects(maintain({ db }, logger), /maintenance incomplete/);
  assert.deepEqual(queues, ["verification", "verificationAudit"]);
  assert.deepEqual(events, [["Verification maintenance incomplete",
    { event: "verification_maintenance_failed", failures: 1 }]]);
  offline = false;
  await maintain({ db }, logger);
  assert.equal(events.length, 1);
});
