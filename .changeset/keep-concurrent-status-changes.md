---
"task-master-ai": patch
---

Fix lost task updates when several Task Master processes work on the same project. Changing a status, updating, appending or deleting a task now reads `tasks.json` inside the file lock, so a change saved by another process in between is no longer overwritten. An empty `tasks.json` now counts as a file without tasks for these changes, as it already did when saving tasks; before, they failed with a JSON error.
