/*
 * Shared project generator for the brazbot website (bot builder and web editor).
 * Pure functions, no DOM: works in the browser (window.BrazbotProject) and in Node (module.exports) for tests.
 */
(function (root) {
  "use strict";

function buildBot(o) {
  const intents = ["GUILDS", "GUILD_MESSAGES", "MESSAGE_CONTENT"];
  if (o.welcome || o.moderation) intents.push("GUILD_MEMBERS");
  if (o.music) intents.push("GUILD_VOICE_STATES");
  if (o.moderation) intents.push("GUILD_MODERATION");
  const imports = new Set(["Bot", "CommandContext"]);
  if (o.embed) imports.add("Embed");
  if (o.buttons) { imports.add("ActionRow"); imports.add("Button"); }
  if (o.moderation) imports.add("ModerationCog");
  if (o.music) imports.add("MusicCog");
  if (o.guild) imports.add("sync_slash_commands");
  const L = [];
  L.push("import os");
  if (o.choices) L.push("from typing import Literal");
  L.push("", "from dotenv import load_dotenv", "", `from brazbot import ${[...imports].sort().join(", ")}`, "", "load_dotenv()", "");
  L.push(`INTENTS = ${JSON.stringify(intents).replace(/,/g, ", ")}`, "", "");
  if (o.guild) L.push(`# Commands appear instantly in this server while you test`, `@sync_slash_commands(guild_id="${o.guild}")`);
  L.push("class MyBot(Bot):");
  if (o.moderation || o.music) {
    L.push("    async def setup_hook(self):");
    if (o.moderation) L.push("        self.add_cog(ModerationCog(self))");
    if (o.music) L.push("        self.add_cog(MusicCog(self))");
    L.push("");
  }
  L.push("    async def on_ready(self, data):", `        print("Online as", data["user"]["username"])`, "", "");
  L.push(`bot = MyBot(command_prefix=${JSON.stringify(o.prefix || "!")}, intents=INTENTS)`, "", "");
  if (o.ping) L.push(`@bot.command(name="ping", description="Show the bot latency")`, "async def ping(ctx: CommandContext):", `    await ctx.reply(f"Pong! {bot.latency * 1000:.0f} ms")`, "", "");
  if (o.embed) L.push(`@bot.command(name="info", description="Show information about this bot")`, "async def info(ctx: CommandContext):",
    `    embed = Embed(title="About me", description="I am built with brazbot.py", color=0x5865F2)`,
    `    embed.add_field(name="Servers", value=str(len(bot.guilds_data)))`, "    await ctx.send(embed=embed)", "", "");
  if (o.choices) L.push(`@bot.command(name="color", description="Pick your favourite color")`,
    `async def color(ctx: CommandContext, choice: Literal["red", "green", "blue"]):`, `    await ctx.send(f"You picked {choice}")`, "", "");
  if (o.buttons) L.push(`@bot.command(name="button", description="Send a button")`, "async def button(ctx: CommandContext):",
    `    row = ActionRow(Button(label="Click me", style=1, custom_id="hello_button"))`,
    `    await ctx.send("Here is a button:", components=[row])`, "", "",
    "async def on_hello_button(interaction):",
    `    await bot.message_handler.send_interaction(interaction, content="You clicked the button!", ephemeral=True)`, "", "",
    `bot.register_component_callback("hello_button", on_hello_button)`, "", "");
  if (o.welcome) L.push("@bot.event", "async def on_guild_member_add(member):",
    `    guild = bot.guilds_data.get(str(member.get("guild_id")), {})`, `    channel_id = guild.get("system_channel_id")`,
    "    if channel_id:", `        user_id = member.get("user", {}).get("id")`,
    `        await bot.message_handler.send_message(channel_id, content=f"Welcome, <@{user_id}>!")`, "", "");
  if (o.errors) L.push("@bot.event", "async def on_command_error(ctx, error):",
    `    await ctx.send(f"Sorry, something went wrong: {error}", ephemeral=True)`, "", "");
  L.push(`if __name__ == "__main__":`, `    bot.run(os.environ["DISCORD_TOKEN"])`, "");
  return L.join("\n");
}

const RUN_WORKFLOW = `name: Test the bot

# Starts the bot on GitHub Actions for a limited time, to try it out.
# GitHub Actions is not meant for hosting a bot around the clock: each run
# stops after the minutes you choose (at most 350). For a bot that is always
# online, use a VPS or a hosting service (see README.md).
on:
  workflow_dispatch:
    inputs:
      minutes:
        description: "How many minutes the bot stays online (1 to 350)"
        default: "30"
        required: true

concurrency:
  group: run-bot
  cancel-in-progress: true

jobs:
  run:
    runs-on: ubuntu-latest
    timeout-minutes: 355
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
          cache: pip
      - name: Install FFmpeg and Opus (voice and music)
        if: hashFiles('requirements-voice.txt') != ''
        run: sudo apt-get update && sudo apt-get install -y ffmpeg libopus0
      - name: Install dependencies
        run: pip install -r requirements.txt
      - name: Check that the token secret exists
        env:
          DISCORD_TOKEN: \${{ secrets.DISCORD_TOKEN }}
        run: |
          if [ -z "$DISCORD_TOKEN" ]; then
            echo "::error::Add the DISCORD_TOKEN secret in Settings > Secrets and variables > Actions"
            exit 1
          fi
      - name: Run the bot
        env:
          DISCORD_TOKEN: \${{ secrets.DISCORD_TOKEN }}
          DISCORD_GUILD_ID: \${{ secrets.DISCORD_GUILD_ID }}
          DISCORD_CHANNEL_ID: \${{ secrets.DISCORD_CHANNEL_ID }}
          OPENAI_API_KEY: \${{ secrets.OPENAI_API_KEY }}
          PYTHONUNBUFFERED: "1"
        run: |
          MINUTES="\${{ github.event.inputs.minutes }}"
          case "$MINUTES" in ''|*[!0-9]*) MINUTES=30 ;; esac
          if [ "$MINUTES" -lt 1 ]; then MINUTES=1; fi
          if [ "$MINUTES" -gt 350 ]; then MINUTES=350; fi
          echo "The bot stays online for $MINUTES minutes."
          timeout --signal=INT "\${MINUTES}m" python bot.py || code=$?
          if [ "\${code:-0}" -eq 124 ] || [ "\${code:-0}" -eq 130 ]; then
            echo "Time is up, the bot was stopped."
          elif [ "\${code:-0}" -ne 0 ]; then
            exit "$code"
          fi
`;

function readme(name, files) {
  const voice = Object.prototype.hasOwnProperty.call(files, "requirements-voice.txt");
  return `# ${name}

A Discord bot made with [brazbot.py](https://iagolirapasssos.github.io/brazbot.py/).

## Run on your computer

1. Create an application at https://discord.com/developers/applications, open **Bot**, copy the token
   and turn on the **MESSAGE CONTENT** and **SERVER MEMBERS** intents.
2. Copy \`.env.example\` to \`.env\` and put your token in it.
3. Install and run:

\`\`\`
python -m venv .venv
source .venv/bin/activate      # Windows: .venv\\Scripts\\activate
pip install -r requirements.txt
python bot.py
\`\`\`
${voice ? "\nVoice and music also need **FFmpeg** and **libopus** installed on the system.\n" : ""}
## Test on GitHub Actions

1. Push this folder to a GitHub repository of yours.
2. In the repository, open **Settings > Secrets and variables > Actions** and add a secret named \`DISCORD_TOKEN\`.
3. Open **Actions > Test the bot > Run workflow** and choose how many minutes it stays online (up to 350).

GitHub Actions is for testing. GitHub does not allow it to keep a bot online all the time.

## Keep it online

Use a small VPS or a hosting service. The included \`Procfile\` works on Railway, Render and Heroku-like
services (start command: \`python bot.py\`), and the \`Dockerfile\` works on any Docker host.
Set \`DISCORD_TOKEN\` as an environment variable there.
`;
}

const GITIGNORE = `.env
.venv/
__pycache__/
*.pyc
`;

/** Normalises a user-chosen project name into something safe for a folder/repository name. */
function slug(name) {
  return String(name || "my-bot").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "my-bot";
}

/**
 * Returns every file of a complete, runnable bot project as { path: content }.
 * `userFiles` are the files edited by the user (must contain bot.py).
 */
function projectFiles(name, userFiles, opts) {
  opts = opts || {};
  const files = Object.assign({}, userFiles);
  const all = Object.values(files).join("\n");
  const usesVoice = /MusicCog|GUILD_VOICE_STATES|VoiceClient\(/.test(all);
  if (!files["requirements.txt"]) {
    files["requirements.txt"] = `brazbot${usesVoice ? "[speed]" : ""}>=${opts.version || "2.0.0"}\npython-dotenv>=1.0\n`;
  }
  if (usesVoice && !files["requirements-voice.txt"]) {
    files["requirements-voice.txt"] = "# Present so the GitHub workflow installs FFmpeg and libopus\n";
  }
  if (!files[".env.example"]) files[".env.example"] = "DISCORD_TOKEN=paste_your_bot_token_here\n";
  if (!files[".gitignore"]) files[".gitignore"] = GITIGNORE;
  if (!files["README.md"]) files["README.md"] = readme(name || "My bot", files);
  if (!files["Procfile"]) files["Procfile"] = "worker: python bot.py\n";
  if (!files["Dockerfile"]) {
    files["Dockerfile"] = `FROM python:3.12-slim\n${usesVoice ? "RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg libopus0 && rm -rf /var/lib/apt/lists/*\n" : ""}WORKDIR /app\nCOPY requirements.txt .\nRUN pip install --no-cache-dir -r requirements.txt\nCOPY . .\nCMD ["python", "bot.py"]\n`;
  }
  files[".github/workflows/run-bot.yml"] = RUN_WORKFLOW;
  return files;
}

const api = { buildBot, projectFiles, slug, RUN_WORKFLOW };
if (typeof module !== "undefined" && module.exports) module.exports = api;
else root.BrazbotProject = api;
})(typeof window !== "undefined" ? window : globalThis);
