# AEM, Reframed

**You are not starting over.**

A candid field guide for experienced AEM practitioners moving from Oak, JCR,
Sling, and author/publish architectures into Edge Delivery Services, DA, and
Helix.

The project starts from a simple premise: people making this transition are
not beginners. The mechanisms are changing, but the hard-earned judgment
required to operate enterprise content is not.

## Editorial principles

1. **No false equivalence.** Similar responsibilities do not imply identical
   architecture or behavior.
2. **No dismissal.** Traditional AEM expertise is treated as durable
   content-systems knowledge, not obsolete vocabulary.
3. **No sales pitch.** Improvements, constraints, open questions, and
   operational tradeoffs are stated plainly.
4. **Evidence over assertion.** Practical examples should show the operation,
   its scope, its result, and what did not happen.
5. **Respect Adobe's direction.** This is an independent practitioner bridge,
   not an alternative Experience Workspace or official product guidance.

## Editorial frame

Every major topic is considered through four lenses:

- **What you know** — the traditional AEM concept and the responsibility it
  carried.
- **What changes** — how EDS and DA redistribute that responsibility.
- **What remains true** — the operational lesson that survives the
  architectural shift.
- **What to unlearn carefully** — assumptions tied to a particular mechanism
  rather than the underlying problem.

## Information architecture

The site is one progressive mental-migration guide: **ten chapters, with no
implied knowledge**. It begins by installing the vocabulary, follows a request
through the new delivery architecture, remaps content and component models,
then moves through authoring, deployment, operations, trade-offs, practice,
and a two-way glossary.

Every chapter participates in the same reader journey:

- a breadcrumb back to the field guide;
- a complete, ordered chapter rail sourced from the authored navigation;
- an in-page table of contents derived from chapter headings;
- explicit previous and next chapter links;
- authored continuation links that remain useful without JavaScript.

The Configuration Service owns the `chapters` query index at
`/query-index.json`. The authored navigation remains the critical source for
chapter order because public query indexes reflect published content, not
source or preview state. The index supports discovery and future guide-hub
listings after publication and rebuild.

## Content and implementation boundary

DA is the canonical source for authored site content. Site content is never
maintained as Git fixtures. Content reads, writes, preview, publication, and
audits are performed through the local `da-cli`.

Git contains the EDS implementation, project documentation, and the pinned DA
target only.

## Environments

- Preview: https://main--aem-reframed--somarc.aem.page/
- Live: https://main--aem-reframed--somarc.aem.live/
- Source repository: https://github.com/somarc/aem-reframed

Live publication is a separate, deliberate boundary. Early editorial and
design work remains preview-only until reviewed.

## Local development

```sh
npm install
npx -y @adobe/aem-cli up --no-open --forward-browser-logs
```

Run quality checks with:

```sh
npm run lint
```

## DA operations

The project target is pinned in `.da.json`:

```json
{
  "org": "somarc",
  "repo": "aem-reframed",
  "branch": "main"
}
```

Use the local CLI implementation:

```sh
node /Users/mhess/aem/aem-code/da/da-cli/bin/da.js site doctor --agent --format json
```

Remote writes are dry-run by default and require an explicit root `--commit`.
