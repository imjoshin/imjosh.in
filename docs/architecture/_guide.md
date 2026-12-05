# Architecture organization

Group architecture by the feature or system a maintainer is changing.

## Files and domains

- Start with one lowercase, snake_case Markdown file per feature at the root of this directory. Prefix guides and templates with an underscore.
- When a domain has two or more distinct topics worth documenting, use a domain directory. A root overview can link them and explain their shared boundary. [Music](music.md) follows this structure.
- Describe shared infrastructure with its own topic when it serves multiple domains. Describe feature-specific integrations with the feature that uses them.

## Updates and pointers

- Verify behavior in source and tests. Use the [template](_template.md) and include the sections that apply.
- Update the affected topic in the same change as new or changed architecture. Link existing guides for procedures and contracts.
- Add the topic to the [index](README.md) or its domain overview. Link it from the closest relevant `AGENTS.md` so contributors can load that context while working in the area.
- Keep `AGENTS.md` canonical. Use a relative `CLAUDE.md` symlink to it, in keeping with the repository convention.
