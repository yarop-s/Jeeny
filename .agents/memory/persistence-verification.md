---
name: Persistence verification
description: Distinguish a finished storage load from a successful load when testing wallet actions.
---

Persistence tests must establish a successful load, not merely that loading
finished, before exercising wallet operations.

**Why:** An outdated minimal fixture omitted the wallet and entered the app's
protective storage-error state. Loading had finished, but writes were correctly
blocked. This looked like broken reward actions until the load error was checked.

**How to apply:** Keep fixtures representative of a valid persisted record and
assert the absence of a storage error. Exercise malformed records separately;
do not relax the app's write protection to make an invalid fixture pass.
