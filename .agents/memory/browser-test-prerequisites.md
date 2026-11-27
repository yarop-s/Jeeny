---
name: Browser test prerequisites
description: Non-obvious system requirements for running downloaded Playwright Chromium in the workspace
---

Treat browser installation and system-library availability as separate prerequisites on NixOS. Mesa alone does not supply the GBM shared library required by Chromium.

**Why:** The browser downloaded successfully but exited before executing any layout checks, first because GLib was absent and then because GBM was still absent after installing Mesa.

**How to apply:** When browser launch fails, inspect the missing shared-library error before changing app code or test assertions. Use the package-management system dependency flow for the missing libraries, including the separate GBM package when needed.
