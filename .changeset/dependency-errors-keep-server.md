---
"task-master-ai": patch
---

Fix MCP server exiting when `add_dependency`, `remove_dependency`, `validate_dependencies` or `fix_dependencies` fails

- A circular, missing or self dependency is now returned to the client as an error, and the server keeps running
- CLI commands still print the error and exit with code 1
