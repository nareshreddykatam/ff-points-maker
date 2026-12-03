import assert from "node:assert/strict";
import test from "node:test";
import { isMissingTemplateReviewStatus } from "./template-schema-compat.ts";

test("identifies only the missing review_status migration state", () => {
  assert.equal(
    isMissingTemplateReviewStatus({
      code: "42703",
      message: "column poster_templates.review_status does not exist",
    }),
    true,
  );
  assert.equal(
    isMissingTemplateReviewStatus({
      code: "PGRST204",
      message: "Could not find review_status in the schema cache",
    }),
    true,
  );
  assert.equal(
    isMissingTemplateReviewStatus({
      code: "42501",
      message: "permission denied for table poster_templates",
    }),
    false,
  );
  assert.equal(
    isMissingTemplateReviewStatus({
      code: "42703",
      message: "column poster_templates.name does not exist",
    }),
    false,
  );
  assert.equal(isMissingTemplateReviewStatus(null), false);
});
