# Agent instructions

Standing rules for agents coding in this repository. Product/i18n/design
contributor notes live in [`CLAUDE.md`](CLAUDE.md) — follow both.

## No comments

Follow the **no-comments** standard
([cursor/plugins `pstack/skills/no-comments`](https://github.com/cursor/plugins/blob/main/pstack/skills/no-comments/SKILL.md))
when writing or editing code.

### When authoring

- Do not add narrative, restating, or “what this does” comments. Prefer clear
  names, types, and structure.
- Do not leave constraint comments (`do not remove`, `do not change wording`,
  `IMPORTANT`, `talk to X before changing`). Encode the constraint in a type,
  runtime check, test, or CI lint instead — then delete the comment.
- Do not paper over a problem with a comment or a scoped suppression
  (`@ts-ignore`, `eslint-disable`, `as any` “for now”). Fix the root cause in
  scope, or land the smallest in-scope fix and report the rest open.
- Never bolt on symptom guards that only exist to justify keeping a comment.

### When reviewing or cleaning a diff

- Delete dead comments and comments that only restate the next line.
- Treat correctness or safety suppressions as bugs to remove, not as
  documentation to keep — unless the root cause is proven out of scope.
- A keep survives only with proof the comment is about something we **cannot**
  change in this repo (external protocol, vendor bug with a ticket, required
  licensed wording). Thin `IMPORTANT` / `do not remove` claims are not enough:
  trace the symbol; if the keep is refuted or still ambiguous, delete the
  comment.
- If a claimed constraint cannot be encoded in scope, delete the comment,
  report the constraint as open, and sketch the out-of-scope encoding.

### Out of scope for this file

The upstream skill’s Comment Sicko / `/architect` / `/why` workflow needs the
**pstack** Cursor plugin. This `AGENTS.md` encodes the coding rule for every
edit; it does not spawn that review pipeline. To run the full slash workflow,
install the plugin and invoke `/no-comments` there.
