# Repository documentation

Keep implementation details close enough to the code that the same change can update both.

| Location | Purpose |
| --- | --- |
| [Repository guides](.) | Setup, conventions, contracts, and operating instructions. |
| [Proposals](proposals/) | Designs under discussion or in progress. Use the [proposal template](proposals/_template.md). |
| [Architecture](architecture/) | Implemented behavior and the boundaries maintainers rely on. |
| [Design handoff](design/) | The supplied visual reference and prototype. |

## From proposal to architecture

1. For a design that needs review, draft it in `proposals/` using `YYYY_MM_feature_name.md`. Record the problem, intended design, and alternatives considered.
2. Refine the proposal as decisions are made and use it during implementation.
3. Once the design ships, move the implemented account into its architecture topic. Update an existing topic when it already owns the system. Verify the shipped behavior, rewrite the future-tense parts, and update the index and nearby agent pointers.

Existing systems and discoveries from maintenance can go straight into architecture. Follow the [writing guide](writing_docs.md) and [architecture guide](architecture/_guide.md).
