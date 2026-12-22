# brazbot.py v2.0.0

[![PyPI](https://img.shields.io/pypi/v/brazbot.svg)](https://pypi.org/project/brazbot/)
[![Python](https://img.shields.io/pypi/pyversions/brazbot.svg)](https://pypi.org/project/brazbot/)
[![CI](https://github.com/iagolirapasssos/brazbot.py/actions/workflows/ci.yml/badge.svg)](https://github.com/iagolirapasssos/brazbot.py/actions/workflows/ci.yml)
[![Docs](https://img.shields.io/badge/docs-GitHub%20Pages-5865F2.svg)](https://iagolirapasssos.github.io/brazbot.py/)

**Website and documentation:** https://iagolirapasssos.github.io/brazbot.py/

**Bot editor in the browser:** https://iagolirapasssos.github.io/brazbot.py/editor.html (download the project or test it on your own GitHub Actions)

**Production-ready native Python library for Discord API v10 and Voice Gateway v8 — built from scratch with zero third-party Discord library dependencies.**


[Discord API v10](https://discord.com/developers/docs/reference)


## Key Features

* **100% Native Discord API v10 & Voice Gateway v8**: Communicates directly with `https://discord.com/api/v10` and `wss://gateway.discord.gg/?v=10&encoding=json` using `aiohttp` and `cryptography`. No wrapper libraries (`discord.py`, `nextcord`, etc.) are used.

* **Compliant with Discord API Library Guidelines (`meew0` specification)**:

  * Explicit `DiscordBot (https://github.com/iagolirapasssos/brazbot.py, 2.0.0)` `User-Agent` header on every request.

  * Pre-emptive per-bucket rate limiting (`X-RateLimit-Bucket`, `X-RateLimit-Remaining`, `X-RateLimit-Reset-After`) keyed by `(method, route_template, major_parameter)` (`channel_id`, `guild_id`, `webhook_id`), plus global `asyncio.Event` lock and `429 Too Many Requests` backoff.

  * Typed `Intents` bitfield (`Intents.default()`, `Intents.all()`) and full Snowflake utilities (`Snowflake`).

* **Voice Gateway v8 & Modern AEAD Encryption**:

  * Connects to `?v=8`, handles Opcode `8 Hello` dynamic heartbeat intervals, and includes sequence recognition (`seq_ack`) in Opcode `3 Heartbeat` and Opcode `6 Resume`.

  * Standard 74-byte UDP IP Discovery packet (`0x0001` request / `0x0002` response).

  * Supports Discord's mandatory modern AEAD voice encryption modes (`aead_aes256_gcm_rtpsize` and `aead_xchacha20_poly1305_rtpsize`).

  * Native `ctypes` `libopus` `OpusEncoder` / `OpusDecoder`, pure-Python `OggOpusDemuxer`, `FFmpegOpusAudio`, and `MusicPlayer` with `yt-dlp` integration.

* **High-Throughput Server Moderation (`brazbot.moderation`)**:

  * **`BatchDeleteQueue`**: Coalesces message deletions from flood bursts or profanity triggers over a configurable window (default `0.5s`) and executes a single `POST /channels/{id}/messages/bulk-delete` call (deleting up to **100 messages per HTTP request** instead of hammering the Discord API with individual `DELETE` calls).

  * **`AntiFloodManager`**: Detects sliding-window message bursts, duplicate spam, mention spam, and CAPS-lock spam, automatically queuing offending messages for bulk deletion and applying temporary timeouts.

  * **`ProfanityFilter`**: Anti-evasion obscene word detector that normalizes leetspeak (`@ -> a`, `$ -> s`, `0 -> o`, `1 -> i`, `3 -> e`), strips Unicode accents/diacritics, removes zero-width characters, collapses character repeats, and syncs directly with native Discord AutoMod v10 rules.

  * **Multi-Message & Full-Channel Cleanup**: `TextChannel.purge()` (paginated 100-message bulk-delete batches) and `TextChannel.clean_all_messages()` (`mode="clone"` wipes an entire channel's history in **2 API calls** via clone + delete, or `mode="batch"` for 100-message bulk batches).

* **Modern Discord v10 Capabilities**:

  * Slash Commands (`@bot.slash_command`), Context Menus (`@bot.user_command`, `@bot.message_command`), Autocomplete, and Modals.

  * **Components v2** (`IS_COMPONENTS_V2 = 1 << 15`): `Container`, `Section`, `TextDisplay`, `Thumbnail`, `MediaGallery`, `FileComponent`, `Separator`, plus `ActionRow`, `Button`, and `SelectMenu`.

  * **Polls API**, **AutoMod v10**, **Bulk Ban** (`POST /guilds/{id}/bulk-ban` up to 200 users in 1 call), **Forum & Stage Channels**, **Scheduled Events**, and **Monetization / Entitlements / SKUs**.

## Installation

Install the latest release from PyPI:

```
pip install brazbot
```

With the optional high-performance extras (`aiodns`, `Brotli`, `PyNaCl`):

```
pip install "brazbot[speed]"
```

Or install the development version straight from GitHub:

```
pip install git+https://github.com/iagolirapasssos/brazbot.py.git
```

You can also clone the repository and install locally or in editable development mode:

```
git clone https://github.com/iagolirapasssos/brazbot.py.git
cd brazbot.py
pip install .
# or for development:
pip install -e ".[speed,dev]"

```

### System Requirements for Voice & Music

* **Python**: `>= 3.10`

* **FFmpeg**: Installed on system `PATH` (for `FFmpegOpusAudio` transcoding)

* **libopus**: System shared library (`libopus.so.0` on Linux, `libopus.dylib` on macOS, or `opus.dll` on Windows) for raw PCM encoding/decoding

## Quick Start: Slash Commands & Prefix Commands

```
import os
from brazbot import Client, CommandContext, Embed, Intents, InteractionContext

intents = Intents.default() | Intents.MESSAGE_CONTENT
bot = Client(command_prefix="!", intents=intents, sync_commands=True)


@bot.event
async def on_ready():
    print(f"Logged in as {bot.user['username']}")


@bot.command(name="ping", description="Check bot responsiveness")
async def ping(ctx: CommandContext):
    await ctx.reply("Pong!")


@bot.slash_command(name="info", description="Display server information")
async def info(ctx: InteractionContext):
    embed = Embed(
        title="BrazBot v2.0.0",
        description="Running natively on Discord HTTP/Gateway API v10.",
        color=0x5865F2,
    )
    await ctx.respond(embed=embed)


if __name__ == "__main__":
    bot.run(os.environ["DISCORD_TOKEN"])

```

## Full Server Moderation Example (Anti-Flood, Bulk Delete & Profanity Filter)

See [examples/example_moderation_bot.py](https://github.com/iagolirapasssos/brazbot.py/blob/main/examples/example_moderation_bot.py) for a complete moderation bot featuring:

* **Automatic flood removal** via `AntiFloodManager` + `BatchDeleteQueue` (deletes up to 100 flood messages in a single `bulk-delete` HTTP request).

* **Bulk message removal & full-channel wipe** (`/purge`, `/purge_user`, `/clean_all`) without forcing the API with individual `DELETE` calls.

* **Anti-evasion obscene word filter** (`ProfanityFilter`) with leetspeak/accent normalization and native Discord AutoMod v10 synchronization (`/automod_sync`).

* **20+ Slash Commands**: `/ban`, `/softban`, `/massban`, `/unban`, `/kick`, `/timeout`, `/untimeout`, `/warn`, `/warnings`, `/clear_warnings`, `/purge`, `/purge_user`, `/clean_all`, `/slowmode`, `/lock`, `/unlock`, `/profanity_add`, `/profanity_remove`, `/profanity_list`, `/antiflood_config`, `/automod_sync`, and `/modstats`.

```
from brazbot import Client, FloodConfig, Intents, ModerationGuard, ProfanityFilter

bot = Client(command_prefix="!", intents=Intents.all(), sync_commands=True)

mod_guard = ModerationGuard(
    bot,
    profanity_filter=ProfanityFilter(words=["badword", "scamlink"]),
    flood_config=FloodConfig(max_messages=5, window_seconds=4.0, auto_timeout_seconds=300),
    flush_interval=0.5,  # Coalesces deletions every 0.5s into bulk-delete calls (up to 100 msgs/call)
)

```

## Package Architecture

```
brazbot/
├── __init__.py             # brazbot.py — Universal, native, asynchronous Python library for building bots on Discord A
├── _version.py             # Single source of the brazbot version (read by pyproject.toml and the HTTP User-Agent).
├── argument_descriptions.py# Helper argument description decorator module preserved for backwards compatibility.
├── attachments.py          # Attachment model for Discord API v10.
├── audit_log_entry.py      # Audit Log Entry model (`AuditLogEntry`) for Discord API v10.
├── autocomplete.py         # `autocomplete_command` decorator for Slash Commands with dynamic autocomplete suggestions.
├── automod.py              # Full AutoModeration (AutoMod) support for Discord API v10.
├── bot.py                  # Core Bot and Gateway v10 Client for the brazbot.py library (`DiscordBot` / `Bot`).
├── bot_itimized.py         # Optimized bot variant with `zlib-stream` Gateway compression enabled by default (`bot_itim
├── buttons.py              # Button components (`Button`, `ButtonStyle`, `ActionRow`, `View`) for Discord API v10.
├── cache.py                # In-memory cache system with Time-To-Live (TTL) expiration and optional size cap.
├── channels.py             # Channel models for Discord API v10 (Channel, TextChannel, VoiceChannel, StageChannel
├── cli.py                  # Official Command-Line Interface (CLI) for the brazbot.py library (`brazbot`).
├── cogs.py                 # Modular Cog system (`Cog`) for clean organization of commands, listeners, and state in lar
├── cogs_builtin.py         # Built-in ready-to-use Cogs for rapid bot creation with brazbot.py
├── commands.py             # Hybrid Command Engine (Prefix + Slash Commands + Context Menus + Autocomplete) for brazbot
├── decorators.py           # Decorators for permission checks, Slash Command synchronization, periodic background tasks
├── dropdowns.py            # Select Menu components (Dropdowns) for Discord API v10
├── embed.py                # Fluent Embed builder for Discord API v10 with semantic color presets.
├── errors.py               # Native exception hierarchy for the brazbot.py library.
├── events.py               # Asynchronous Gateway Event Handler for the brazbot.py library.
├── eventstype.py           # Audit Log Event Types for Discord API v10.
├── file.py                 # Utility class for uploading local files (`File`) in Discord API v10.
├── forms.py                # Modal Forms (`Form`, `FormField`) for Discord API v10 (Interaction Callback Type 9).
├── greedy_union.py         # Generic `Greedy[T]` type for variable-length command arguments in brazbot.py.
├── guilds.py               # Full Guild model for Discord API v10.
├── http.py                 # Centralized asynchronous HTTP client for direct communication with Discord API v10.
├── literal_arguments.py    # Backwards compatibility helper for `literal_command`.
├── member.py               # Member and VoiceState models for Discord API v10.
├── message_handler.py      # Full Message, Reaction, Interaction, Modal, Poll, and Webhook Handler for Discord API v10.
├── messages.py             # Message models (`Message`, `PartialMessage`) and re-export of `MessageHandler` for compati
├── moderation.py           # Advanced Server Moderation Engine for brazbot.py (Discord API v10).
├── music.py                # Full Music and Audio Extraction Engine (`yt-dlp`) for the brazbot.py library.
├── optional_arguments.py   # Backwards compatibility helper for `optional_argument_command`.
├── permissions.py          # Native Permissions and Gateway Intents system for Discord API v10.
├── polls.py                # Native Polls support for Discord API v10.
├── responses.py            # Interaction Response object (`InteractionResponse`) for Discord API v10.
├── roles.py                # Role model for Discord API v10.
├── scheduled_events.py     # Guild Scheduled Events management for Discord API v10.
├── snowflake.py            # Utilities for manipulating Discord Snowflakes (64-bit unique identifiers).
├── soundboard.py           # Soundboard support for Discord API v10.
├── subgroups.py            # Subcommand Groups (`SubCommandGroup`) compatible with both prefix commands
├── threads.py              # Thread model for Discord API v10.
├── utils.py                # Utility functions for rapid Embed creation, unique IDs, timestamp formatting, and paginati
├── voiceclient.py          # Native Voice Client for the brazbot.py library (Discord Voice Gateway v8 + UDP RTP AEAD).
└── webhooks.py             # Full Webhook model for Discord API v10.
```

## Running Tests

```
pip install -e ".[dev]"
pytest
```

## Releasing a new version

1. Change the version in `brazbot/_version.py` and add an entry to `CHANGELOG.md`.
2. Run the **Release** workflow in the Actions tab (or push a `vX.Y.Z` tag). It tests, builds, creates the
   `vX.Y.Z` tag and the GitHub Release, and publishes to PyPI through Trusted Publishing.

## License

Released under the [MIT License](https://github.com/iagolirapasssos/brazbot.py/blob/main/LICENSE).