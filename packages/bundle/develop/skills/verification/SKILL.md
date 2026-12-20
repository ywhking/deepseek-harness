---
name: verification
description: Run the relevant tests, typecheck, lint, and build checks for an implementation, record exact commands and results, and report unmet acceptance criteria or blockers without claiming unverified success.
whenToUse: Use before declaring implementation complete, before committing or merging, or when the user asks for verification evidence.
---

# Verification

Verify the implementation against the PRD acceptance criteria and architecture constraints with real commands and observed output. A claim of completion requires evidence from the commands actually run.

## Workflow

1. **Check the project environment**: confirm the project working path is configured, exists, and is writable; the Git repository path or URL is accessible; and the working main branch exists. Inspect Git status and the intended change set so verification covers the right files.
2. **Select the checks that match the change** using the repository's documented commands and the implementation plan:
   - focused tests for the changed packages and behavior;
   - relevant integration, end-to-end, or snapshot tests for user-, model-, or process-visible behavior;
   - typecheck;
   - lint;
   - build and any generated-artifact or repository gates required by the changed surface;
   - requirement acceptance checks and architecture compliance checks from `docs/development/`.
3. **Run the commands** and capture the exact command lines, exit codes, and relevant output. Distinguish passed, failed, skipped, and blocked checks. Do not retry away real failures or skip required checks silently.
4. **Compare results with the acceptance criteria**: for each requirement or acceptance criterion, state the evidence that verifies it or the gap that remains. If a check cannot run, state why and what remains unverified.
5. **Fix or report**: when a check fails, diagnose it through the `debugging` skill and re-run the affected checks. If a failure requires changing requirements or architecture, stop and ask the user.
6. **Write the verification report** at `docs/development/<slug>-verification.md`: environment, change scope, commands and results, acceptance-criteria coverage, architecture compliance status, residual risks, and any unrun checks. Deliver it with `present` and summarize results in the closing response.

## Quality rules

- Report only commands actually run and their real results; never predict or infer a pass.
- Include relevant failures and skipped checks, not only successful output.
- Keep verification documents under `docs/development/`.
- Reply in the user's language.
