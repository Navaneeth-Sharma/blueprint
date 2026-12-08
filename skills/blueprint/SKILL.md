---
name: blueprint
description: Explore → Decide (ADR) → Build lifecycle that breaks any change into micro features and specifies each in detail. Each phase writes one long HTML page, plain theme, fixed outline: product requirement, summary, the whole flow, a flow per micro feature, contracts, change list, testing plan, risks and the decision; questions go to the user in chat. Use when the user says /blueprint, "blueprint explore|decide|build", wants to research a change before deciding, write an architecture decision record (ADR), or build and verify end to end against an ADR.
---

# Blueprint

Three phases, one folder per change, one page per phase. **Each phase ends at a review gate: stop and wait for the user.**

| Phase | Invocation | Page | Gate |
|---|---|---|---|
| 1 Explore | `/blueprint explore <topic>` | `explore.html` | the user answers the Q# in chat |
| 2 Decide | `/blueprint decide [answers]` | `adr.html` | the user accepts the ADR |
| 3 Build | `/blueprint build` | `build.html` | every E# and C# has a result |

No phase given: open the newest record folder and run the first phase whose page is missing. If all three exist, ask what to do.

## Focus: micro features

Any size of change works, but the detail lives at the micro-feature level. A micro feature (M#) is one behaviour change a reviewer can hold in their head: usually a handful of files and one visible effect.

- Explore breaks the topic into micro features M1, M2… in its `Micro features` section: one line of scope each, what it depends on, and a rough size (S, M or L). A small change is just M1.
- Every M# that changes behaviour gets its own Flow section: a sequence diagram and a logic flow. With two or more M#, tag every E#, C# and T# with its M#: an `M#` column in the edge-case table, one case matrix per M#, and the M# in each task's row.
- More than 3 micro features, or ones that could ship independently: ask in chat whether to keep one record or open one per micro feature, and recommend one. If the user picks separate records, set the explore page's status to `Split` and start a new record (explore) for each M#.
- Diagrams show only the parts a micro feature touches, plus one neighbour on each side.

### Detail cues

For each micro feature, walk these cues and write an edge case for every one that applies. Give concrete inputs and the exact result (value, status code, message, file or database state). Skip cues that don't apply. Never write "handles errors gracefully".

- **Inputs:** empty, missing, too long, wrong type, unicode, whitespace, duplicates
- **Boundaries:** zero, one, max, off by one, limits and quotas, dates and time zones
- **State:** first run, repeat run (idempotency), failure halfway through, concurrent calls, retries
- **Failure:** a dependency down or slow (timeouts), permission denied, disk or network full
- **Compatibility:** existing data, old clients and flags, migrations, rollback
- **Security:** who may call it, what it must not leak, injection
- **Observability:** what gets logged or measured, and how you'd notice in production that it broke

Each micro feature's case matrix crosses its 2–4 most important conditions. Every row is one concrete combination with an exact expected result. `check.py` warns when a record grows past 5 decisions, 20 edge cases, 16 matrix cases or 8 tasks per micro feature.

## Records

`docs/adr/NNNN-slug/` at the repo root, one HTML file per phase. `NNNN` = highest existing number + 1, zero-padded to 4; before taking it, check that no remote branch adds `docs/adr/NNNN-*` and no open issue or PR claims `ADR-NNNN` (`gh search issues "ADR-NNNN" --state open`), since a duplicate number merges with no conflict. Every page's title is `ADR-NNNN <short name>`. Owner = `git config user.name`. `new.sh` also writes `index.html`, which opens the furthest phase written so far. When the repo keeps its ADRs as markdown (`docs/adr/NNNN-*.md`), Decide also writes the ADR there, and the record folder sits beside it.

## The page

One page per phase, read top to bottom, with a fixed outline on the left that the page script builds from the sections. The reader may read only this page: start each section with one line that says what it shows, then the table or diagram.

- **Header band** (`header.band`, first in `<main>`): `band-no` "ADR-NNNN · Phase · Rev X", the `h1`, `band-sub` (the change in two or three sentences), `owners`, the `phases` stepper (earlier phases `done` and linked, this one `now`), and `band-meta` (Status, Date, Owner, Published).
- **Owners:** every repo, service or team the change touches is one `li` in `owners`, with class `o1`…`o6` and a few words on what changes there. Put the same class on that owner's diagram nodes, sequence actors, flow steps and cards, so a box's tint says who changes it. The outline's key is built from the band.
- **Sections:** `<section id="…"><h2>Title</h2>…</section>`, numbered 00, 01… by the page. An `h3` with an `id` is a sub-entry in the outline.
- **Footer:** owner, Rev and date, the commits the page was written against, what it supersedes, the tracking issue.

### Decide: `adr.html`

In this order. `check.py` fails the page without the sections marked required.

| Section (`id`) | What goes in it |
|---|---|
| Product requirement (`product`, required) | `h3`s: **Who needs it** (users and how many, what goes wrong today with evidence, why now) · **What the user sees** (Moment · sees or does · exact copy · E#, from the entry point through the empty and error states; a `figure.shot` screenshot or mock when there is UI) · **What it must do** (Requirement · Detail) · **How we'll know it works** (Measure · Target · Measured where, with one guardrail) · **Scope** (In and Out cards) |
| Summary (`summary`, required) | `tldr` Problem / Decision / Verify by, then a few bullets: what the user gets, how it works, why this design, what each owner changes |
| The whole flow (`whole-flow`, required) | A block diagram of every part the change touches, tinted by owner and marked new, changed, external or removed; then one card per owner on what it does |
| Flow N: name (`M1`, `M2`…) | One per M# that changes behaviour: a `meta` line with the M# chip, its sequence diagram with failure paths as `seq-frag` alt/else, and its logic flow, every guard top to bottom. A decision (`li.dec`) is phrased so yes continues down; its no branch is a `span.exit` ending in the exact result and the E# that proves it |
| Schemas and contracts (`contracts`) | Surface · Before · After · D# for every endpoint, event, schema, config or migration, breaking changes in bold; payloads as `pre`, field rules as `kv`. Leave it out only when no contract changes |
| Change list (`changes`, required) | Per owner (an `h3` with an id): Id · Change · Where · Proves it. Every T# names the D# it implements and the E# and C# that prove it |
| Testing plan (`testing`, required) | Edge cases E# (`table.cases`), carried from explore and walked again with the detail cues, each with its exact expected result and the D# or S# that handles it; one case matrix C# per M# (`table.matrix`, last two columns Expected and Result). Status `planned` |
| Findings and answers (`answers`) | Q# → answer → the D# it drives, and where each answer came from; what happened to each explore F# |
| Risks and open items (`risks`, required) | Item · Why it matters · Plan; a `risk` callout for each big one |
| Decision (`decision`, required) | The D# ledger: statement, why (cite F# and Q#), consequences; a Considered · Why not chosen table for the rejected O#; rollout, rollback and out of scope as callouts |

### Explore: `explore.html`

Product requirement (`product`, a draft: who, what goes wrong, why now, the success measure, scope) · Summary (`summary`: `tldr` Problem / Why now / Leaning) · The whole flow today (`whole-flow`) · Flow N today, per M# (ids `flow-1`, `flow-2`…, the M# chip linking to the ledger) · Micro features (`micro`: the M# `ledger`) · Findings (`findings`: F# with source as `file:line` or URL, and confidence) · Options (`options`: 2–4 O# with pros, cons, effort and risk; the leaning one `.pick`) · Early edge cases (`testing`: E# with status `open`) · Risks and open items (`risks`) · Questions, asked in chat (`questions`: the Q# `ledger`, each with its options, the recommended one marked, and "asked in chat"). All but the flows are required.

### Build: `build.html`

What users get (`product`: what a user can do now and can't yet; each product D# held, changed or deferred; the metric as shipped and the `file:line` that emits it; launch state; gaps users will notice) · Summary (`summary`: `tldr` Shipped / Verified / Left) · The whole flow as built (`whole-flow`), each deviation from the ADR in a callout at the top · Flow N as built · Planned vs built (`built`: every T#, and any D# no task covered, as `done`, `changed`, `deferred` or `added`, with `file:line`; every `changed` says why) · Testing results (`testing`: the ADR's E# and C# with `pass`, `fail` or `untested`, linking evidence; E# found during the build appended) · Evidence (`evidence`: one `details.evidence` per command) · Risks and follow-ups (`risks`). All required except the flows.

Every phase page has at least one block, one sequence and one flow diagram: Explore draws today, Decide the target, Build what runs.

## Questions go in chat

Explore ends by asking every Q# in chat: each decision the user must make, product and technical, with 2–4 options, the recommended one first and marked, and one line on why it matters. Each question stands on its own: it names what it decides. Use the harness's question tool when it has one (Claude Code: `AskUserQuestion`, up to 4 questions a call; omp: its ask tool); otherwise a numbered list in the reply with options as `| A | … |` rows. The page records the same Q# in its Questions section; it holds no answer forms.

## IDs: the glue

`F` findings · `O` options · `Q` questions · `M` micro features · `D` decisions · `S` sequence steps · `E` edge cases · `C` matrix cases · `T` tasks.

- An ID never changes meaning once written. E3 in `adr.html` is E3 in `build.html`. New items take the next free number.
- Where each is defined: F, O, Q and M on `explore.html`; M (as the Flow sections' ids), D, T, E and C on `adr.html`; results and evidence on `build.html`.
- Every item carries `id="E3"`. Reference it with `<a class="id" href="#E3">E3</a>` on the same page, or with the page named, like `href="adr.html#E3"`. The chip text must match the target.
- S# are positional: the page numbers its `.msg` steps in document order across all its diagrams. Don't write S ids; after editing a diagram, re-check any S# you referenced.

## Writing pages

`$BP` = this skill's directory (for example `~/.claude/skills/blueprint`).

1. Read the component markup: `sed -n '/<main>/,$p' $BP/template.html`. It is a sample Decide page; a heading's `tag` names the phases a section belongs to. Copy markup from there. **Never write CSS, `<style>` or `<script>`:** the theme is fixed and every class you need exists. Inline `style` is only for the integer diagram variables `--n`, `--from` and `--to`.
2. Write only what goes inside `<main>` to a temp file: the header band, the sections, the footer.
3. Assemble the page: `sh $BP/new.sh docs/adr/0007-slug/adr.html "ADR-0007 Webhook dedupe" "<two or three plain sentences on what the page is>" < adr-body.html`. The third argument, optional, becomes the `claude:search` summary a claude.ai artifact asks every page to carry.
4. Lint the record: `python3 $BP/check.py docs/adr/0007-slug`. Fix every error and re-run until it's clean. Mention any warning that matters to the reviewer. If `python3` is missing, say you skipped the lint.
5. Show the page:
   - **Claude Code with an artifact tool:** publish the phase's page, with every page in the record folder keyed by file name so the phase links work, and icon `blueprint` on the first publish. Write the URL into the band's *Published* field. Later phases republish the same artifact. Read the page's comments before revising.
   - **omp or anywhere else:** `python3 $BP/serve.py docs/adr/0007-slug/adr.html` prints a local URL to give the user; the server reuses itself across phases and exits after 4 hours idle. Use omp's `publish_artifact` only when the user asks for a shareable link.
   - **No `python3`:** `open <page>` (macOS) or `xdg-open`, and print the path.
6. Revisions after review: edit the page in place, bump *Rev* (A → B → C), lint, and republish to the same place.

Status pills: `pass` green · `fail` red · `warn` amber · `info` blue · no class = grey. Band status: `Exploring`/`Split` (info), `Proposed`/`Amended`/`Partially verified` (warn), `Accepted`/`Verified` (pass), `Blocked` (fail). Tables with class `cases` or `matrix` get a tally line printed under them.

## Phase 1: Explore

Understand the problem and bring out every decision the user has to make. No code changes.

1. Restate the problem in two sentences. If it's too vague to research, ask one question and stop. Don't write a page yet.
2. Break it into micro features (see Focus).
3. Research: a codebase sweep, plus docs or the web when an outside API or library is involved. Run these in parallel as subagents when your harness has them (Claude Code: the Agent tool with `Explore` and `general-purpose`; omp: its task tool); otherwise research inline. Ask for facts with sources (`file:line` or URL) and a confidence level.
4. Write `explore.html` (band status `Exploring`, phase 1 `now`).
5. Ask the Q# in chat (see Questions go in chat). **Stop.** The answers drive `/blueprint decide`.

## Phase 2: Decide (ADR)

Input: `explore.html` (read it from `<main` on) and the user's answers to the Q#, from the chat or the `/blueprint decide` message. For a Q still unanswered, take the recommended option and record it in an `assume` callout. The Findings and answers section says where each answer came from.

Write `adr.html` (status `Proposed`, phase 1 `done` and linked, phase 2 `now`). **Stop.** When the user accepts, set status `Accepted`, bump Rev, lint and republish.

## Phase 3: Build and verify

Input: `adr.html`, with status `Accepted`. If it isn't accepted, ask before building. If the user accepts in the same message, set the status to `Accepted` and bump Rev first.

1. Implement the T# tasks in order. Use TDD where the code has tests. Commit only when the user asks.
2. Verify end to end by running the real thing (server plus curl, the CLI, a browser for UI), not only unit tests. Exercise every E# and C#. Record the exact command and the observed output.
3. Each E# and C# gets `pass`, `fail` or `untested`. **Never write pass for something you didn't run.** Untested is an honest result.
4. Write `build.html` (status `Verified`, `Partially verified` or `Blocked`; phases 1 and 2 `done` and linked).
5. If a decision changed during the build, don't rewrite the ADR's decisions. Add a callout at the top of `adr.html` (`Amended — see build.html#built`), set its status to `Amended` and republish.
6. **Stop.** Report the tallies to the user.
