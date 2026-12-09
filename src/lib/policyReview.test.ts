import assert from "node:assert/strict";
import { test } from "node:test";
import { basicReview, riskStatement } from "./policyReview";

const PROCEDURE = `1. Purpose
This procedure sets out how the organization selects suppliers and pays them.
2. Selecting a supplier
Purchases above AED 50,000 require three written quotations from suppliers.
3. Paying a supplier
Invoices are matched to the purchase order. Payments are released by the Finance Manager.
Changes to supplier bank details are accepted by email from the supplier.`;

test("basic review proposes risks only for topics the document mentions", () => {
  const out = basicReview({ title: "Supplier procedure", type: "Procedure", dept: "Finance", text: PROCEDURE });
  const titles = out.risks.map((r) => r.title);
  assert.ok(titles.includes("Supplier fails to deliver what the organization depends on"));
  assert.ok(titles.includes("Incorrect or fraudulent payment"));
  assert.ok(!titles.includes("Injury to staff or visitors"), "health and safety is not mentioned");
  assert.ok(out.risks.length <= 6);
});

test("basic review assigns risks to the document's department and quotes the source sentence", () => {
  const out = basicReview({ title: "Supplier procedure", type: "Procedure", dept: "Finance", text: PROCEDURE });
  for (const r of out.risks) {
    assert.equal(r.dept, "Finance");
    assert.equal(r.tier, 2);
    assert.ok(r.source.length > 0);
  }
  const supplier = out.risks.find((r) => r.category === "Third-Party Risk");
  assert.match(supplier!.source, /supplier/i);
});

test("basic review is honest about what it is and flags document weaknesses", () => {
  const out = basicReview({ title: "Supplier procedure", type: "Procedure", dept: "Finance", text: PROCEDURE });
  assert.match(out.summary, /keyword scan/i);
  assert.ok(out.gaps.includes("No review cycle is stated (for example, reviewed every year)."));
  assert.ok(out.gaps.includes("It does not say how exceptions are approved."));
});

test("a stated owner and review cycle are not reported as gaps", () => {
  const out = basicReview({ title: "P", type: "Policy", dept: "Legal", text: `${PROCEDURE}\nThe Head of Finance is the owner of this procedure. It is reviewed every year. Exceptions are approved by the CFO and problems are escalated to the CFO.` });
  assert.deepEqual(out.gaps, []);
});

test("empty text yields no risks and no gaps", () => {
  const out = basicReview({ title: "Empty", type: "Policy", dept: "Legal", text: "   " });
  assert.deepEqual(out.risks, []);
  assert.deepEqual(out.gaps, []);
});

test("risk statement reads as one sentence", () => {
  assert.equal(riskStatement({ cause: "a single supplier", event: "late delivery", impact: "postponed examinations" }), "Because of a single supplier, late delivery may occur, resulting in postponed examinations.");
});
