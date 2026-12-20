---
name: defect-reporting
description: Write reproducible defect reports with severity, requirement or architecture reference, environment, steps, expected versus actual behavior, and evidence, distinguishing confirmed defects from environment or document issues.
whenToUse: Use when end-to-end testing finds a failure or mismatch, when the user asks for a defect report, or when updating defect status after a regression run.
---

# Defect reporting

Report every confirmed mismatch between documented expectations and observed behavior with enough evidence to reproduce and trace it. Record defects under `docs/testing/`; never fix production code or silently adjust expectations.

## Workflow

1. **Check the project environment**: confirm the project working path is configured, exists, and is writable; the Git repository path or URL is accessible; and the working main branch exists. Testing documents stay under `docs/testing/`.
2. **Establish the documented expectation**: cite the requirement ID and acceptance criteria under `docs/prd/`, or the architecture constraint, interface, error rule, or decision record under `docs/architecture/` and `docs/architecture/adr/`. If the expected behavior is not documented, contradictory, or ambiguous, report a document gap or conflict instead of a defect.
3. **Confirm the actual behavior**: reproduce the failure with the smallest reliable steps or command; capture environment, build or version, logs, exit codes, output, and artifacts. Separate confirmed defects from environment, setup, or test issues and record the evidence.
4. **Write each defect** in `docs/testing/<slug>-defects.md` with:
   - defect ID, title, severity, and status;
   - requirement or architecture reference;
   - environment and preconditions;
   - exact reproduction steps or command;
   - expected versus actual behavior;
   - evidence (logs, output, exit codes, artifacts);
   - affected test case IDs and blocking impact.
5. **Keep the defect list current**: update status after reruns, link regression results, and avoid duplicates. Never resolve a defect by weakening the test or changing the requirement or architecture documents without an explicit user request.
6. **Review and deliver**: verify every claim is backed by observed evidence and every reference resolves to a source document, test case, or command. Deliver the defect report with `present`.

## Quality rules

- Distinguish confirmed product defects from environment, setup, test, and document issues.
- Do not include speculative defects without evidence; state uncertainty explicitly.
- Never modify production code, PRD, or architecture documents to clear a defect.
- Reply in the user's language.
