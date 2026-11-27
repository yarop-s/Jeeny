---
name: Browser test prerequisites
description: System-library prerequisites and remote keyboard-delivery limits in browser verification
---

Treat browser installation and system-library availability as separate prerequisites on NixOS. Mesa alone does not supply the GBM shared library required by Chromium.

**Why:** The browser downloaded successfully but exited before executing any layout checks, first because GLib was absent and then because GBM was still absent after installing Mesa.

**How to apply:** When browser launch fails, inspect the missing shared-library error before changing app code or test assertions. Use the package-management system dependency flow for the missing libraries, including the separate GBM package when needed.

Distinguish a failed remote key command from a failed application keyboard handler.

**Why:** Remote key commands produced no map zoom on an explicitly focused host,
while equivalent DOM keyboard events on that same host correctly zoomed in and
out. The physical-input delivery path was not established; repeated remote
keypress attempts did not resolve the uncertainty.

**How to apply:** Scope focus and measurements to the visible surface, especially
when an expanded modal and its background share controls. Compare delivered DOM
events before changing keyboard logic. If only remote key delivery remains
uncertain, disclose that verification gap rather than claiming physical-keyboard
success or repeatedly rerunning an entire rider journey.
