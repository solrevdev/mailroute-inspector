# Feature specs

Each planned feature has one spec here and one GitHub issue that links to it. The spec holds the design and changes through commits. The issue tracks status and discussion.

| # | Feature | Status | Issue |
| --- | --- | --- | --- |
| 001 | [Gmail support](001-gmail-support.md) | Planned | [#1](https://github.com/solrevdev/mailroute-inspector/issues/1) |
| 002 | [Outlook add-in](002-outlook-add-in.md) | Parked: tenant blocks custom add-ins | [#2](https://github.com/solrevdev/mailroute-inspector/issues/2) |
| 003 | [Firefox](003-firefox.md) | Idea | [#3](https://github.com/solrevdev/mailroute-inspector/issues/3) |
| 004 | [Web page and bookmarklet](004-web-page-and-bookmarklet.md) | Idea | [#4](https://github.com/solrevdev/mailroute-inspector/issues/4) |

Status values: Idea, Planned, Blocked, Parked, In progress, Done, Dropped. Parked means not possible now, kept for later.

## Writing a spec

Copy the outline below into `NNN-short-name.md`, open an issue that links to it, and add a row above.

```markdown
# NNN: Title

Status: Idea | Issue: #N | Updated: YYYY-MM-DD

## Goal
One or two sentences on what the user can do afterwards.

## Out of scope

## Design

## Privacy and permissions
What new data, permissions or hosts this needs, and why.

## Risks

## Tests
Unit, e2e and the manual check in the real product.

## Open questions

## Done when
```

See [../PRIOR_ART.md](../PRIOR_ART.md) for similar tools.

Keep fixtures to `example.com`, `example.net` and `example.org`, as everywhere else in the repo.
