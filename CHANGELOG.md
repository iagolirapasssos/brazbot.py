# Changelog

All notable changes to brazbot.py are listed here. Versions follow [Semantic Versioning](https://semver.org/).

## [2.0.0] - 2026-12-22

First release published on PyPI (`pip install brazbot`).

### Fixed
- Event listeners ran two or three times per event (`on_message_create`, `on_interaction_create`, `on_ready` and any `on_*` listener). Each listener now runs exactly once.
- Rate limits: routes with a minor ID (for example deleting a message) shared one bucket across every channel and guild, slowing unrelated requests. Buckets are now kept per channel, guild or webhook again.
- Gateway: answering a RECONNECT (opcode 7) closed the socket with code 1000, which ends the session, so RESUME never worked. It now closes with 4000 and resumes.
- Gateway: a connection that stopped answering heartbeats was never detected. A missing HEARTBEAT_ACK now triggers a reconnect and RESUME.
- Gateway: close codes 4007 and 4009 now start a fresh IDENTIFY instead of retrying RESUME forever.
- Errors raised inside commands were lost in background tasks. They now go to `on_command_error(ctx, error)` listeners, or to the log when there is none. Background tasks are also kept alive until they finish.
- Autocomplete did not work for options inside subcommands or subcommand groups.
- Slash command sync ignored changes to choices, autocomplete, channel types, value limits, command types and nested subcommands, so those changes never reached Discord.
- Sending files mutated the caller's payload dictionary.
- The moderation test could not import the example bot, and 11 examples started a bot as soon as they were imported.
- README examples used names that did not exist (`InteractionContext`, `ctx.respond`, `ModerationGuard(..., profanity_filter=...)`); they now work, and the README is checked by the tests.

### Added
- `InteractionContext` alias, `ctx.respond()`, and `ModerationGuard(bot, profanity_filter=..., flood_config=..., flush_interval=...)`.
- `brazbot` command-line tool installed with the package (`brazbot version`, `brazbot doctor`, `brazbot init`).
- `py.typed` marker, single version source in `brazbot/_version.py`, modern `pyproject.toml` metadata.
- Website on GitHub Pages with guide (English and Portuguese), API reference generated from the source, examples gallery and a bot builder.
- Web bot editor: write a bot in the browser with templates and the library examples, download the whole project as a .zip, or save it to your own GitHub repository and test it on your own GitHub Actions (up to 350 minutes per run).
- GitHub Actions: CI on Python 3.10 to 3.13, package checks, website deploy, and a Release workflow that creates the tag, the GitHub Release and publishes to PyPI.
