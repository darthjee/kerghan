# Rewrite product.md and drop the specs.md decision column

`docs/agents/product.md`:

- "No file uploads, no GitHub webhooks" bullet: replace "(see #40's admin role/guard and #41's admin user-lookup/recovery-link tool)" with a direct description, "(the admin role, its `@AdminOnly()` guard and the admin user-lookup/recovery-link tool, defined in [Admin and events](modules/auth/admin-and-events.md))". Check that page actually defines the lookup/recovery-link tool; if it lives elsewhere, link that page.
- The five "Decided by ..." lead-ins (Integrations #295, Repositories epic #444, Issues and Projects epic #483, Default user epic #366, User approval epic #389): rewrite each as "The full definition is in the [<module>](...)" and keep the existing links.

`docs/agents/specs.md`, "Completed specs" table: drop the "Product decision" column (header, separator and the last cell of every row). "Now defined in" stays the pointer. If any prose around the table mentions that column, update it.

## Files to Change
- `docs/agents/product.md` — admin-tool bullet and the five "Decided by" lead-ins.
- `docs/agents/specs.md` — remove the "Product decision" column of the "Completed specs" table.
