# Backend requirements for approved UI

The current database provides private template records, versioning, grants, `poster_payload`, and a platform-admin predicate. It does not provide an organiser upload intake table, review queue, image-to-mapping persistence, or a workflow that links a private uploaded image to the existing poster template system.

The current match-result revision stores one `screenshot_path`. Manual scoring now allows several references in the browser for comparison, but only the selected attached image is associated with the saved revision. Persisting several screenshots per revision requires a private evidence-reference relation with ordering, ownership checks, retention rules, and signed-URL access; that schema change was not part of this UI-only phase.

Before persistent organiser uploads can be enabled:

1. Add a private Storage bucket and policies that scope each original PNG/JPG to its organisation and authorised reviewers.
2. Add an upload-intake table with organisation, owner, storage path, dimensions, content hash, detector status, timestamps, and review state. Store fractions and mapping version separately from the immutable original image.
3. Add atomic, audited admin actions for accepting/rejecting intake and writing a template mapping. Enforce the existing platform-admin predicate server-side and the organisation scope in RLS.
4. Define how an accepted mapping becomes an existing `poster_templates` version and how it is granted to an organisation. Keep originals private and deliver previews through signed URLs.
5. Add cleanup and audit retention rules. Never make the upload bucket public.

No migrations, Storage changes, policies, or database writes were made in this UI task. The normal workspace upload shell is browser-local and explicitly says it is not persisted. The admin review panel is disabled and says the queue is disconnected.

The supplied detector is experimental. It currently refuses semantic column mapping and routes plausible rows to admin review; it cannot establish a Ready state on its own. Readiness must require an independently checked mapping and a successful full-capacity sample render with no overflow.
