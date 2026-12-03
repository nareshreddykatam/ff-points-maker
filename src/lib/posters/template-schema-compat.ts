type DatabaseError = { code?: string; message?: string } | null | undefined;

export function isMissingTemplateReviewStatus(error: DatabaseError) {
  if (!error || !["42703", "PGRST204"].includes(error.code ?? "")) return false;
  return /review_status/i.test(error.message ?? "");
}
