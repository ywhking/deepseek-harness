---
name: e2e-execution
description: Run the required end-to-end tests and flows in a reproducible environment, capture exact commands, environment, outputs, exit codes, and artifacts, and record pass or fail results without weakening tests.
whenToUse: Use when executing end-to-end tests or test cases, when the user asks to run verification flows, or after test authoring or fixes need execution evidence.
---

# End-to-end execution

Execute end-to-end tests and flows in a reproducible environment and record what actually happened. Results must cite the exact command, environment, exit code, and observed output; never infer or predict a pass.

## Workflow

1. **Check the project environment**: confirm the project working path is configured, exists, and is writable; the Git repository path or URL is accessible; and the working main branch exists. Inspect Git status and the build or artifact state the run depends on. Never discard uncommitted work. Testing documents stay under `docs/testing/`.
2. **Prepare the run**: read the test plan and cases under `docs/testing/`, the relevant PRD acceptance criteria under `docs/prd/`, and architecture constraints under `docs/architecture/`. Confirm required dependencies, services, test data, ports, credentials, and cleanup; prepare them as documented instead of improvising.
3. **Execute the tests**:
   - run the focused automated end-to-end tests and required manual or scripted flows;
   - capture each exact command, working directory, environment settings, exit code, and relevant output or artifacts;
   - distinguish passed, failed, skipped, and blocked cases;
   - do not skip, weaken, or rewrite failing tests to make the run pass, and do not retry away real failures.
4. **Record the results**: for each executed case, record the case ID, command, result, evidence, and linked requirement or architecture reference. Capture failures with enough detail for reproduction.
5. **Report defects and blockers**: for every failed expected behavior, record expected versus actual behavior, steps, evidence, and the requirement or architecture reference in `docs/testing/<slug>-defects.md`; distinguish confirmed defects from environment, setup, or document issues. Stop and ask when the source documents are missing or contradictory.
6. **Write the execution record** in `docs/testing/<slug>-report.md`: environment, commands, exit codes, results by case and requirement, artifacts, failures, and skipped or blocked checks. Deliver updated documents with `present` and summarize results in the closing response.

## Quality rules

- Report only commands actually run and their real results; include failures and skipped checks.
- Never claim success from a partial run or an unexecuted case.
- Do not change production code or PRD and architecture documents; report defects and inconsistencies.
- Leave the environment and test data in the documented state after the run.
- Reply in the user's language.
