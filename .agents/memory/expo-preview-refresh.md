---
name: Expo preview refresh
description: Distinguishing stale development refresh errors from actual rider app failures
---

After changes spanning the rider provider and its consumers, the compiler-enabled Expo preview can retain stale hook or context identities in an already-open Fast Refresh session.

**Why:** During coordinated contract edits, hot sessions emitted invalid-hook or missing-provider errors while a cold-loaded browser rendered cleanly and native exports and provider tests passed.

**How to apply:** Judge the coherent finished change in a cold-loaded preview after the normal batch restart. Do not change React dependencies to address an error observed only in the stale session. Investigate any error that remains on cold load normally.
