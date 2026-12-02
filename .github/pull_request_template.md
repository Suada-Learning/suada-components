<!-- Claude fills this from the /suada:review receipt. By hand: a few lines per part, delete what doesn't apply. -->

**Trello:** <!-- card link -->

## What & why

<!-- 2–4 lines: what changes for users and why. -->

## Changes

<!-- By area, with the key files. -->

## How it was tested

<!-- The tests run and their results (the receipt lists them), plus the manual steps. -->

## Risk

<!-- low / medium / high, and why. Set the matching `risk:` label. -->

## Security and privacy

<!-- Claude: the receipt's rules line. By hand: tick what applies, or write "none touched". Rules and their policy
sources: suada-claude plugins/suada/rules/securityPrivacyRules.md -->
- [ ] Personal data: new fields have a purpose and retention; responses, logs and analytics carry no more than needed
- [ ] No new outside service gets personal data without Lewie's sign-off (new sub-processor)
- [ ] No secrets in code, config, tests or CI; none logged or returned
- [ ] Access: every new operation has a role gate and tenant scope; privileged actions are recorded
- [ ] Deletion and exports reach the new data; exports are role-gated and logged
- [ ] No real personal data in tests, seeds or demo data

## Related PRs

<!-- The same branch in other repos, with the merge order (backend first, then clients, then Cypress). -->

## Screenshots

<!-- UI changes: before and after. -->

**Proof video:** <!-- the link from /suada:proof-video, or add the no-proof-video label -->
