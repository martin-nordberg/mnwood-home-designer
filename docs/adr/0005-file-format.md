# 0005. Files: versioned JSON, compressed when large

- **Status:** Accepted
- **Date:** 2026-12-28
- **Requirements:** FILE-01 to FILE-04, NFR-03
- **Design:** [design.md §14.1](../design.md)

## Context

Designs live in the user's own files and must outlive versions of the app. Tracing images can make them large.

## Decision

1. A `.mnhd` file is JSON: `{format: "mnhd", formatVersion, appVersion, design}`, with all lengths in inches.
2. It's written as **plain, readable text** up to 5 MB, and with gzip above that. Opening recognizes either by its first bytes. There's no setting for it.
3. Opening goes through fixed steps: version check, migration one version at a time, then full validation with Valibot. Only then is the open design replaced. Errors name the field that's wrong.
4. A file from a newer version is refused, with a message to update the app.
5. The format **may change freely until the `phase-1` tag**. From then on, old files keep opening (R-12), and a sample file is frozen at every format version.

## Evidence

Tests cover plain and compressed round trips, damaged and foreign files, files changed by another program, launching from the computer, and recovery after a crash.

## Consequences

- Designs can be compared and repaired in a text editor, except for large ones.
- Anything saved before the `phase-1` tag may stop opening.

## Alternatives considered

- **A zip with separate images**: smaller changes on disk, but harder to read and to write in one step.
- **Always compressed**: saves little for normal designs, and hides the text.

## To verify

- On Windows: install the app, then open a `.mnhd` file by double-clicking it.
