---
'create-openfort': patch
'@openfort/react': patch
---

Hardened `useAuthCallback` email callback dispatch, eliminated filesystem TOCTOU races in `create-openfort` manifest updates, sanitized newline characters in backend template logging, and patched `ws` and `glob` (replacing `ts-node-dev` with `tsx`) in the backend template.
