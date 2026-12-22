# ------------------------------------------------------------------------------
# Blocord runtime: helpers used by the code generated from the blocks.
# Everything here uses the public API of brazbot.py (Discord API v10).
# ------------------------------------------------------------------------------
import asyncio
import json
import logging
import os
import random
import re
import time
import unicodedata
from datetime import datetime, timezone

from brazbot import ActionRow, Bot, Button, CommandContext, Embed, Poll, VoiceChannel  # noqa: F401

log = logging.getLogger("blocord")

def _utc(ts):
    return datetime.fromtimestamp(ts, timezone.utc).replace(tzinfo=None)


STATUS_TYPES = {"Jogando": 0, "Transmitindo": 1, "Ouvindo": 2, "Assistindo": 3, "Competindo": 5}
DATA_FILE = os.environ.get("BLOCORD_DATA_FILE", "blocord_data.json")


class BlocordRuntime:
    """Small helpers behind each block. Errors are logged and never stop the bot."""

    def __init__(self, bot):
        self.bot = bot
        self.max_concurrency = 3
        self._sem = asyncio.Semaphore(self.max_concurrency)
        self.retry_jitter_ms = 250
        self.max_retries = 3
        self.cooldowns = {}
        self.flood = {}
        self.profanity_words = {"palavrao", "idiota", "otario", "badword"}
        self.last_invite_url = ""
        self.last_reply = {}
        self.broadcast_handlers = {}
        self.loops = []
        self._loops_started = False
        self.data = self._load()

    @staticmethod
    def on_error(exc):
        log.error("Erro num bloco: %s", exc, exc_info=(type(exc), exc, exc.__traceback__))

    # ---------------- persistence (XP, coins, key/value) ----------------
    def _load(self):
        try:
            with open(DATA_FILE, encoding="utf-8") as fh:
                data = json.load(fh)
        except (OSError, ValueError):
            data = {}
        for key in ("kv", "xp", "coins"):
            data.setdefault(key, {})
        return data

    def save(self):
        try:
            with open(DATA_FILE, "w", encoding="utf-8") as fh:
                json.dump(self.data, fh, ensure_ascii=False, indent=2)
        except OSError as exc:
            log.warning("Could not save %s: %s", DATA_FILE, exc)

    # ---------------- small value helpers ----------------
    @staticmethod
    def num(value):
        if isinstance(value, bool):
            return int(value)
        if isinstance(value, (int, float)):
            return value
        try:
            text = str(value).strip().replace(",", ".")
            return float(text) if "." in text else int(text)
        except (TypeError, ValueError):
            return 0

    def add(self, a, b):
        if isinstance(a, (int, float)) and not isinstance(a, bool):
            return a + self.num(b)
        return f"{a}{b}"

    @staticmethod
    def text(value):
        return "" if value is None else str(value)

    @staticmethod
    def item(lst, n):
        try:
            return list(lst)[int(n) - 1]
        except (IndexError, TypeError, ValueError):
            return ""

    @staticmethod
    def now(which):
        t = datetime.now()
        return {"hora": t.hour, "minuto": t.minute, "segundo": t.second, "dia": t.day, "mes": t.month, "ano": t.year}.get(which, 0)

    @staticmethod
    def text_fn(value, fn):
        s = "" if value is None else str(value)
        return {"mai": s.upper(), "min": s.lower(), "aparar": s.strip()}.get(fn, s)

    @staticmethod
    def json_obj(pairs):
        return {str(k): v for k, v in pairs}

    # ---------------- context helpers ----------------
    @staticmethod
    def channel_id(ctx):
        return str(getattr(ctx, "channel_id", "") or os.environ.get("DISCORD_CHANNEL_ID", ""))

    @staticmethod
    def guild_id(ctx):
        return str(getattr(ctx, "guild_id", "") or os.environ.get("DISCORD_GUILD_ID", ""))

    @staticmethod
    def author_id(ctx):
        author = getattr(ctx, "author", None)
        return str(getattr(author, "id", "") or "") if author else ""

    @staticmethod
    def author_name(ctx):
        author = getattr(ctx, "author", None)
        return str(getattr(author, "username", "") or "") if author else ""

    def arg(self, ctx, n):
        options = list((getattr(ctx, "options", None) or {}).values())
        if options:
            return self.item(options, n)
        parts = str(getattr(ctx, "content", "") or "").split()
        return self.item(parts[1:], n)

    def mentions_bot(self, ctx):
        me = str((self.bot.user or {}).get("id", ""))
        msg = getattr(ctx, "message", {}) or {}
        return bool(me) and any(str(u.get("id")) == me for u in msg.get("mentions", []) or [])

    def message_context(self, data):
        """Builds a CommandContext for a message event, or None for messages written by bots."""
        if not isinstance(data, dict) or (data.get("author") or {}).get("bot"):
            return None
        return CommandContext(self.bot, data)

    def member_context(self, data):
        data = data or {}
        user = data.get("user") or {}
        return CommandContext(self.bot, {"guild_id": data.get("guild_id"), "author": user,
                                         "channel_id": os.environ.get("DISCORD_CHANNEL_ID", "")})

    def interaction_context(self, interaction):
        return CommandContext(self.bot, interaction, interaction=interaction)

    async def has_perm(self, ctx, perm):
        """True when the author has the permission (or is an administrator) in this server."""
        gid, uid = self.guild_id(ctx), self.author_id(ctx)
        if not gid or not uid:
            return False
        perms = 0
        author = getattr(ctx, "author", None)
        raw = getattr(author, "_raw", {}) if author else {}
        if isinstance(raw, dict) and raw.get("permissions") is not None:
            perms = int(raw.get("permissions") or 0)
        else:
            member = await self.request("GET", f"/guilds/{gid}/members/{uid}") or {}
            roles = await self.request("GET", f"/guilds/{gid}/roles") or []
            guild = await self.request("GET", f"/guilds/{gid}") or {}
            if str(guild.get("owner_id")) == uid:
                return True
            mine = set(map(str, member.get("roles", []))) | {gid}
            for role in roles:
                if str(role.get("id")) in mine:
                    perms |= int(role.get("permissions") or 0)
        bits = {"ADMINISTRATOR": 1 << 3, "MANAGE_MESSAGES": 1 << 13, "BAN_MEMBERS": 1 << 2,
                "KICK_MEMBERS": 1 << 1, "MANAGE_CHANNELS": 1 << 4, "MANAGE_ROLES": 1 << 28}
        return bool(perms & bits["ADMINISTRATOR"]) or bool(perms & bits.get(perm, 0))

    # ---------------- HTTP with concurrency limit and 429 retry ----------------
    def configure_rate_limit(self, max_per_sec=40, max_concurrency=3):
        self.max_concurrency = max(1, int(self.num(max_concurrency)))
        self._sem = asyncio.Semaphore(self.max_concurrency)

    def set_retry(self, jitter_ms=250, max_retries=3):
        self.retry_jitter_ms = self.num(jitter_ms)
        self.max_retries = max(0, int(self.num(max_retries)))

    async def request(self, method, route, json_data=None, reason=None):
        async with self._sem:
            for attempt in range(self.max_retries + 1):
                try:
                    return await self.bot.http.request(method, route, json_data=json_data, reason=reason,
                                                       raise_on_error=True)
                except Exception as exc:  # noqa: BLE001
                    retry_after = getattr(exc, "retry_after", None)
                    if retry_after and attempt < self.max_retries:
                        await asyncio.sleep(float(retry_after) + self.retry_jitter_ms / 1000 + random.uniform(0.05, 0.25))
                        continue
                    log.error("%s %s failed: %s", method, route, exc)
                    return None

    # ---------------- cooldown ----------------
    def _cd_key(self, ctx, scope):
        if scope == "guild":
            return f"g:{self.guild_id(ctx)}"
        if scope == "channel":
            return f"c:{self.channel_id(ctx)}"
        if scope == "global":
            return "global"
        return f"u:{self.author_id(ctx)}"

    def cooldown_left(self, ctx, scope="user"):
        return max(0.0, self.cooldowns.get(self._cd_key(ctx, scope), 0.0) - time.monotonic())

    def on_cooldown(self, ctx, scope="user"):
        return self.cooldown_left(ctx, scope) > 0

    async def cooldown(self, ctx, seconds=5, scope="user", warning="Aguarde antes de usar novamente."):
        left = self.cooldown_left(ctx, scope)
        if left > 0:
            await self.reply(ctx, f"{warning} ({left:.1f}s)")
            return False
        self.cooldowns[self._cd_key(ctx, scope)] = time.monotonic() + float(self.num(seconds))
        return True

    # ---------------- messages ----------------
    async def reply(self, ctx, text):
        text = self.text(text)[:2000] or "..."
        try:
            if ctx is not None and (getattr(ctx, "interaction", None) or getattr(ctx, "channel_id", None)):
                res = await ctx.reply(text)
            elif self.channel_id(ctx):
                res = await self.bot.message_handler.send_message(self.channel_id(ctx), content=text)
            else:
                log.info("[reply] %s", text)
                return None
            if isinstance(res, dict) and res.get("id"):
                self.last_reply[self.channel_id(ctx)] = res["id"]
            return res
        except Exception as exc:  # noqa: BLE001
            log.error("Could not reply: %s", exc)

    async def send(self, ctx, **kwargs):
        try:
            if ctx is not None and (getattr(ctx, "interaction", None) or getattr(ctx, "channel_id", None)):
                return await ctx.send(**kwargs)
            if self.channel_id(ctx):
                return await self.bot.message_handler.send_message(self.channel_id(ctx), **kwargs)
            log.info("[send] %s", kwargs)
        except Exception as exc:  # noqa: BLE001
            log.error("Could not send: %s", exc)

    async def reply_temp(self, ctx, text, seconds):
        res = await self.reply(ctx, text)
        mid = res.get("id") if isinstance(res, dict) else None
        if mid:
            await asyncio.sleep(float(self.num(seconds)))
            await self.request("DELETE", f"/channels/{self.channel_id(ctx)}/messages/{mid}")

    async def send_channel(self, channel_id, text):
        return await self.request("POST", f"/channels/{channel_id}/messages", {"content": self.text(text)[:2000]})

    async def embed(self, ctx, title, desc, color="#5865F2", footer=None):
        e = Embed(title=self.text(title)[:256], description=self.text(desc)[:4096],
                  color=int(str(color).lstrip("#"), 16))
        if footer:
            e.set_footer(self.text(footer))
        return await self.send(ctx, embed=e)

    def _message_id(self, ctx):
        msg = getattr(ctx, "message", {}) or {}
        return msg.get("id") if not getattr(ctx, "interaction", None) else None

    async def react(self, ctx, emoji):
        mid = self._message_id(ctx)
        if mid:
            await self.bot.message_handler.add_reaction(self.channel_id(ctx), mid, self.text(emoji))

    async def edit_last(self, ctx, text):
        if getattr(ctx, "interaction", None):
            return await ctx.edit_original_response(self.text(text))
        mid = self.last_reply.get(self.channel_id(ctx))
        if mid:
            return await self.request("PATCH", f"/channels/{self.channel_id(ctx)}/messages/{mid}", {"content": self.text(text)})

    async def delete_message(self, ctx):
        mid = self._message_id(ctx)
        if mid:
            await self.request("DELETE", f"/channels/{self.channel_id(ctx)}/messages/{mid}")

    async def pin(self, ctx, action="pin"):
        mid = self._message_id(ctx)
        if mid:
            await self.request("PUT" if action == "pin" else "DELETE", f"/channels/{self.channel_id(ctx)}/pins/{mid}")

    async def typing(self, ctx, seconds):
        end = time.monotonic() + float(self.num(seconds))
        while time.monotonic() < end:
            await self.request("POST", f"/channels/{self.channel_id(ctx)}/typing")
            await asyncio.sleep(min(8.0, max(0.1, end - time.monotonic())))

    async def followup(self, ctx, text, ephemeral=False):
        return await self.send(ctx, content=self.text(text), ephemeral=ephemeral)

    # ---------------- components ----------------
    async def buttons(self, ctx, text, buttons):
        row = ActionRow(*[Button(label=self.text(label)[:80], custom_id=str(cid), style=style) for label, cid, style in buttons])
        return await self.send(ctx, content=self.text(text), components=[row])

    async def link_button(self, ctx, text, label, url):
        row = ActionRow(Button(label=self.text(label)[:80], url=self.text(url), style=5))
        return await self.send(ctx, content=self.text(text), components=[row])

    async def container(self, ctx, text, button_text, button_id):
        # Components v2 (flag IS_COMPONENTS_V2 = 1 << 15): container with text and a button
        payload = {"flags": 1 << 15, "components": [{"type": 17, "components": [
            {"type": 10, "content": self.text(text)},
            {"type": 1, "components": [{"type": 2, "style": 1, "label": self.text(button_text)[:80], "custom_id": str(button_id)}]},
        ]}]}
        interaction = getattr(ctx, "interaction", None)
        if interaction and not interaction.get("_responded") and not interaction.get("_deferred"):
            interaction["_responded"] = True
            return await self.request("POST", f"/interactions/{interaction['id']}/{interaction['token']}/callback",
                                      {"type": 4, "data": payload})
        return await self.request("POST", f"/channels/{self.channel_id(ctx)}/messages", payload)

    async def select_menu(self, ctx, custom_id, placeholder, options):
        items = [o for o in re.split(r"[|,]", self.text(options)) if o.strip()][:25]
        comp = {"type": 1, "components": [{"type": 3, "custom_id": str(custom_id), "placeholder": self.text(placeholder)[:150],
                                           "options": [{"label": o.strip()[:100], "value": o.strip()[:100]} for o in items]}]}
        return await self.send(ctx, content=self.text(placeholder), components=[comp])

    async def modal(self, ctx, title, field, custom_id):
        interaction = getattr(ctx, "interaction", None)
        if not interaction:
            return await self.reply(ctx, "Formulários só abrem a partir de um comando / ou de um botão.")
        payload = {"type": 9, "data": {"custom_id": str(custom_id), "title": self.text(title)[:45], "components": [
            {"type": 1, "components": [{"type": 4, "custom_id": "campo", "label": self.text(field)[:45], "style": 1}]}]}}
        interaction["_responded"] = True
        return await self.request("POST", f"/interactions/{interaction['id']}/{interaction['token']}/callback", payload)

    async def poll(self, ctx, question, options):
        answers = [o.strip() for o in self.text(options).split("|") if o.strip()][:10] or ["Sim", "Não"]
        return await self.send(ctx, poll=Poll(question=self.text(question)[:300], answers=answers))

    # ---------------- moderation ----------------
    @staticmethod
    def _normalize(text):
        text = unicodedata.normalize("NFD", str(text or "").lower())
        text = "".join(c for c in text if unicodedata.category(c) != "Mn")
        return text.translate(str.maketrans("@4310$5", "aaeiosS".lower()))

    def has_profanity(self, ctx):
        words = re.findall(r"[a-z0-9]+", self._normalize(getattr(ctx, "content", "")))
        return any(w in self.profanity_words for w in words)

    async def profanity(self, ctx, action="apagar_avisar"):
        """Returns True when the message was handled (so the rest of the script stops)."""
        if not self.has_profanity(ctx):
            return False
        await self.delete_message(ctx)
        if action == "apagar_avisar":
            await self.send_channel(self.channel_id(ctx), f"<@{self.author_id(ctx)}>, sua mensagem foi removida pelo filtro.")
        elif action == "timeout":
            await self.timeout(ctx, 5, "Filtro de palavras")
        return True

    def is_flooding(self, ctx, max_messages=5, window=5):
        key = f"{self.guild_id(ctx)}:{self.author_id(ctx)}"
        now = time.monotonic()
        recent = [t for t in self.flood.get(key, []) if now - t < float(self.num(window))] + [now]
        self.flood[key] = recent
        return len(recent) > int(self.num(max_messages))

    async def antiflood(self, ctx, max_messages=5, window=5):
        if not self.is_flooding(ctx, max_messages, window):
            return False
        await self.delete_message(ctx)
        await self.timeout(ctx, 1, "Flood")
        return True

    async def purge(self, ctx, amount):
        channel_id = self.channel_id(ctx)
        msgs = await self.request("GET", f"/channels/{channel_id}/messages?limit={max(2, min(100, int(self.num(amount))))}") or []
        ids = [m["id"] for m in msgs if isinstance(m, dict)]
        if len(ids) >= 2:
            await self.request("POST", f"/channels/{channel_id}/messages/bulk-delete", {"messages": ids})
        elif ids:
            await self.request("DELETE", f"/channels/{channel_id}/messages/{ids[0]}")

    async def clean_all(self, ctx, mode="batch"):
        from brazbot import TextChannel
        channel = await TextChannel.from_channel_id(self.bot, self.guild_id(ctx), self.channel_id(ctx))
        return await channel.clean_all_messages(strategy="clone" if mode == "clone" else "batch")

    async def slowmode(self, ctx, seconds):
        await self.request("PATCH", f"/channels/{self.channel_id(ctx)}", {"rate_limit_per_user": int(self.num(seconds))})

    async def lockdown(self, ctx, lock=True):
        gid = self.guild_id(ctx)
        send_messages = 1 << 11
        body = {"type": 0, "deny": str(send_messages) if lock else "0", "allow": "0"}
        await self.request("PUT", f"/channels/{self.channel_id(ctx)}/permissions/{gid}", body)

    @staticmethod
    def user_id(value):
        m = re.search(r"\d{15,22}", str(value or ""))
        return m.group(0) if m else str(value or "")

    async def warn(self, ctx, user, reason):
        await self.reply(ctx, f"Advertência para <@{self.user_id(user)}>: {self.text(reason)}")

    async def kick(self, ctx, user, reason):
        await self.request("DELETE", f"/guilds/{self.guild_id(ctx)}/members/{self.user_id(user)}", reason=self.text(reason))

    async def ban(self, ctx, user, reason, days=0):
        await self.request("PUT", f"/guilds/{self.guild_id(ctx)}/bans/{self.user_id(user)}",
                           {"delete_message_seconds": int(self.num(days)) * 86400}, reason=self.text(reason))

    async def unban(self, ctx, user):
        await self.request("DELETE", f"/guilds/{self.guild_id(ctx)}/bans/{self.user_id(user)}")

    async def bulk_ban(self, ctx, users, reason):
        ids = [self.user_id(u) for u in (users if isinstance(users, list) else re.split(r"[\s,|]+", self.text(users))) if u]
        if ids:
            await self.request("POST", f"/guilds/{self.guild_id(ctx)}/bulk-ban", {"user_ids": ids[:200]}, reason=self.text(reason))

    async def timeout(self, ctx, minutes, reason="", user=None):
        uid = self.user_id(user) if user else self.author_id(ctx)
        minutes = max(0.0, min(40320.0, float(self.num(minutes))))  # Discord allows up to 28 days
        until = _utc(time.time() + minutes * 60).isoformat() + "Z"
        await self.request("PATCH", f"/guilds/{self.guild_id(ctx)}/members/{uid}",
                           {"communication_disabled_until": until}, reason=self.text(reason))

    async def automod_rule(self, ctx, name, pattern):
        body = {"name": self.text(name)[:100], "event_type": 1, "trigger_type": 1,
                "trigger_metadata": {"keyword_filter": [w.strip() for w in self.text(pattern).split(",") if w.strip()]},
                "actions": [{"type": 1}], "enabled": True}
        await self.request("POST", f"/guilds/{self.guild_id(ctx)}/auto-moderation/rules", body)

    async def block_links(self, ctx, allowed):
        allow = [d.strip() for d in self.text(allowed).split(",") if d.strip()]
        body = {"name": "Bloquear links", "event_type": 1, "trigger_type": 1,
                "trigger_metadata": {"regex_patterns": [r"https?://\S+"], "allow_list": [f"*{d}*" for d in allow]},
                "actions": [{"type": 1}], "enabled": True}
        await self.request("POST", f"/guilds/{self.guild_id(ctx)}/auto-moderation/rules", body)

    async def anti_raid(self, ctx, minutes):
        minutes = max(0.0, min(1440.0, float(self.num(minutes))))  # Discord allows up to 24 hours
        until = _utc(time.time() + minutes * 60).isoformat() + "Z"
        await self.request("PUT", f"/guilds/{self.guild_id(ctx)}/incident-actions",
                           {"invites_disabled_until": until, "dms_disabled_until": until})

    # ---------------- slash commands ----------------
    def _payloads(self):
        return self.bot.command_handler._build_slash_command_payloads()

    async def clear_commands(self, scope="ambos", guild_id=""):
        app = self.bot.application_id
        if scope in ("ambos", "global"):
            await self.request("PUT", f"/applications/{app}/commands", [])
        if scope in ("ambos", "guild") and guild_id:
            await self.request("PUT", f"/applications/{app}/guilds/{guild_id}/commands", [])

    async def sync_local(self, guild_id, clear="ambos"):
        app = self.bot.application_id
        if not guild_id:
            log.warning("Set DISCORD_GUILD_ID to register commands in a test server.")
            return
        if clear in ("ambos", "global"):
            await self.request("PUT", f"/applications/{app}/commands", [])
        await self.request("PUT", f"/applications/{app}/guilds/{guild_id}/commands", self._payloads())

    async def sync_global(self, guild_id="", clear_local=True):
        app = self.bot.application_id
        if clear_local and guild_id:
            await self.request("PUT", f"/applications/{app}/guilds/{guild_id}/commands", [])
        await self.request("PUT", f"/applications/{app}/commands", self._payloads())

    async def delete_command(self, name, scope="ambos", guild_id=""):
        app = self.bot.application_id
        routes = []
        if scope in ("ambos", "global"):
            routes.append(f"/applications/{app}/commands")
        if scope in ("ambos", "guild") and guild_id:
            routes.append(f"/applications/{app}/guilds/{guild_id}/commands")
        for route in routes:
            for cmd in await self.request("GET", route) or []:
                if cmd.get("name") == name:
                    await self.request("DELETE", f"{route}/{cmd['id']}")

    def registered_commands(self):
        return ", ".join(f"/{name}" for name in self.bot.command_handler.commands)

    # ---------------- presence ----------------
    async def presence(self, kind, text):
        await self.bot.change_presence(self.text(text), activity_type=STATUS_TYPES.get(kind, 0))

    async def status(self, status):
        name = ""
        try:
            await self.bot.change_presence(name, status=status)
        except Exception as exc:  # noqa: BLE001
            log.error("Could not change status: %s", exc)

    async def nickname(self, ctx, nick):
        await self.request("PATCH", f"/guilds/{self.guild_id(ctx)}/members/@me", {"nick": self.text(nick)[:32]})

    async def move_member(self, ctx, member, channel):
        await self.request("PATCH", f"/guilds/{self.guild_id(ctx)}/members/{self.user_id(member)}", {"channel_id": self.user_id(channel)})

    # ---------------- voice and music ----------------
    async def join_voice(self, ctx, channel_id=None):
        try:
            gid = self.guild_id(ctx)
            cid = self.user_id(channel_id) if channel_id and self.user_id(channel_id).isdigit() else None
            if not cid:
                author = getattr(ctx, "author", None)
                voice = getattr(author, "voice", None) if author else None
                cid = str(getattr(getattr(voice, "channel", None), "id", "") or "")
            if not cid:
                await self.reply(ctx, "Entre num canal de voz ou informe o ID do canal.")
                return None
            channel = await VoiceChannel.from_channel_id(self.bot, gid, cid)
            return await channel.connect()
        except Exception as exc:  # noqa: BLE001
            log.error("Could not join voice: %s", exc)
            await self.reply(ctx, f"Não consegui entrar no canal de voz: {exc}")

    def _player(self, ctx):
        return self.bot.get_music_player(self.guild_id(ctx))

    async def leave_voice(self, ctx):
        vc = self.bot.voice_clients.get(self.guild_id(ctx))
        if vc:
            await vc.disconnect()

    async def play(self, ctx, query):
        if hasattr(ctx, "defer") and getattr(ctx, "interaction", None):
            await ctx.defer()
        vc = self.bot.voice_clients.get(self.guild_id(ctx))
        if not vc or not vc.is_connected():
            vc = await self.join_voice(ctx)
            if not vc:
                return
        player = self._player(ctx)
        player.text_channel_id = self.channel_id(ctx)
        tracks = await self.enqueue(ctx, query)
        await self.reply(ctx, f"Na fila: {tracks[0].title}" if tracks else "Nenhuma música encontrada.")

    async def enqueue(self, ctx, query):
        try:
            return await self._player(ctx).enqueue(self.text(query), requester=self.author_name(ctx) or "Blocord")
        except Exception as exc:  # noqa: BLE001
            log.error("Could not load the song: %s", exc)
            return []

    async def music(self, ctx, action):
        vc = self.bot.voice_clients.get(self.guild_id(ctx))
        if not vc:
            return
        if action == "pausar":
            await vc.pause()
        elif action == "retomar":
            await vc.resume()
        elif action == "pular":
            await vc.stop()
        elif action == "parar":
            self._player(ctx).queue.clear()
            await vc.stop()

    def set_volume(self, ctx, percent):
        self._player(ctx).set_volume(max(0, min(200, self.num(percent))) / 100)

    def change_volume(self, ctx, delta):
        player = self._player(ctx)
        player.set_volume(max(0.0, min(2.0, float(player.volume) + self.num(delta) / 100)))

    def volume(self, ctx):
        return round(float(self._player(ctx).volume) * 100)

    def current_track(self, ctx):
        current = self._player(ctx).current
        return current.title if current else "nada tocando"

    async def set_filter(self, ctx, name):
        await self._player(ctx).set_filter("normal" if name == "lofi_radio" else name)

    @staticmethod
    def browser_only(feature):
        log.info("'%s' só funciona no simulador do editor de blocos.", feature)

    # ---------------- threads, roles, webhooks, invites, events ----------------
    async def create_thread(self, ctx, name, minutes=60):
        return await self.request("POST", f"/channels/{self.channel_id(ctx)}/threads",
                                  {"name": self.text(name)[:100], "auto_archive_duration": int(minutes), "type": 11})

    async def forum_post(self, ctx, title, message):
        return await self.request("POST", f"/channels/{self.channel_id(ctx)}/threads",
                                  {"name": self.text(title)[:100], "message": {"content": self.text(message)}})

    async def thread_state(self, thread_id, action):
        body = {"archive": {"archived": True}, "lock": {"locked": True}, "unarchive": {"archived": False}}.get(action, {})
        await self.request("PATCH", f"/channels/{self.user_id(thread_id)}", body)

    async def rename_thread(self, thread_id, name):
        await self.request("PATCH", f"/channels/{self.user_id(thread_id)}", {"name": self.text(name)[:100]})

    async def delete_thread(self, thread_id):
        await self.request("DELETE", f"/channels/{self.user_id(thread_id)}")

    async def thread_member(self, user, thread_id, add=True):
        await self.request("PUT" if add else "DELETE", f"/channels/{self.user_id(thread_id)}/thread-members/{self.user_id(user)}")

    async def active_threads(self, ctx):
        res = await self.request("GET", f"/guilds/{self.guild_id(ctx)}/threads/active") or {}
        return ", ".join(t.get("name", "") for t in res.get("threads", []))

    async def role(self, ctx, role_id, user, add=True):
        await self.request("PUT" if add else "DELETE",
                           f"/guilds/{self.guild_id(ctx)}/members/{self.user_id(user)}/roles/{self.user_id(role_id)}")

    async def webhook_send(self, ctx, name, text):
        hook = await self.bot.message_handler.create_webhook(self.channel_id(ctx), self.text(name)[:80] or "Blocord")
        if hook and hook.get("token"):
            await self.request("POST", f"/webhooks/{hook['id']}/{hook['token']}", {"content": self.text(text)})
            await self.request("DELETE", f"/webhooks/{hook['id']}/{hook['token']}")

    async def webhook_url(self, url, message):
        m = re.match(r"https://(?:\w+\.)?discord(?:app)?\.com/api/webhooks/(\d+)/([\w-]+)", self.text(url))
        if not m:
            log.error("Invalid Discord webhook URL")
            return
        await self.request("POST", f"/webhooks/{m.group(1)}/{m.group(2)}", {"content": self.text(message)})

    async def crosspost(self, ctx):
        mid = self._message_id(ctx)
        if mid:
            await self.request("POST", f"/channels/{self.channel_id(ctx)}/messages/{mid}/crosspost")

    async def create_invite(self, ctx, uses, minutes):
        res = await self.request("POST", f"/channels/{self.channel_id(ctx)}/invites",
                                 {"max_uses": int(self.num(uses)), "max_age": int(self.num(minutes)) * 60}) or {}
        if res.get("code"):
            self.last_invite_url = f"https://discord.gg/{res['code']}"
        return self.last_invite_url

    async def schedule_event(self, ctx, name, description):
        start = _utc(time.time() + 3600).isoformat() + "Z"
        end = _utc(time.time() + 7200).isoformat() + "Z"
        await self.request("POST", f"/guilds/{self.guild_id(ctx)}/scheduled-events", {
            "name": self.text(name)[:100], "description": self.text(description)[:1000], "privacy_level": 2,
            "scheduled_start_time": start, "scheduled_end_time": end, "entity_type": 3,
            "entity_metadata": {"location": "Discord"}})

    # ---------------- economy and key/value ----------------
    def give_xp(self, user, amount):
        uid = self.user_id(user)
        self.data["xp"][uid] = self.num(self.data["xp"].get(uid, 0)) + self.num(amount)
        self.save()

    def give_coins(self, user, amount):
        uid = self.user_id(user)
        self.data["coins"][uid] = self.num(self.data["coins"].get(uid, 0)) + self.num(amount)
        self.save()

    def xp(self, user):
        return self.data["xp"].get(self.user_id(user), 0)

    def kv_set(self, key, value):
        self.data["kv"][self.text(key)] = value
        self.save()

    def kv_get(self, key):
        return self.data["kv"].get(self.text(key), "")

    def ranking(self):
        top = sorted(self.data["xp"].items(), key=lambda kv: -self.num(kv[1]))[:5]
        return ", ".join(f"<@{u}>: {x} XP" for u, x in top) or "ninguém ainda"

    # ---------------- AI (optional: set OPENAI_API_KEY) ----------------
    async def _ai(self, prompt, system="Você é um assistente útil num servidor do Discord."):
        key = os.environ.get("OPENAI_API_KEY", "")
        if not key:
            return None
        import aiohttp
        body = {"model": os.environ.get("OPENAI_MODEL", "gpt-4o-mini"),
                "messages": [{"role": "system", "content": system}, {"role": "user", "content": prompt}]}
        try:
            async with aiohttp.ClientSession() as session:
                async with session.post("https://api.openai.com/v1/chat/completions", json=body,
                                        headers={"Authorization": f"Bearer {key}"}, timeout=aiohttp.ClientTimeout(total=60)) as r:
                    data = await r.json()
                    return data["choices"][0]["message"]["content"].strip()
        except Exception as exc:  # noqa: BLE001
            log.error("AI request failed: %s", exc)
            return None

    async def ai_reply(self, ctx, persona):
        answer = await self._ai(self.text(getattr(ctx, "content", "")), f"Responda como: {persona}.")
        await self.reply(ctx, answer or "Para usar IA, adicione o segredo OPENAI_API_KEY.")

    async def ai_summary(self, ctx, amount):
        msgs = await self.request("GET", f"/channels/{self.channel_id(ctx)}/messages?limit={max(1, min(100, int(self.num(amount))))}") or []
        text = "\n".join(f"{(m.get('author') or {}).get('username')}: {m.get('content')}" for m in reversed(msgs))
        answer = await self._ai("Resuma esta conversa em português:\n" + text)
        await self.reply(ctx, answer or "Para usar IA, adicione o segredo OPENAI_API_KEY.")

    async def translate(self, text, lang):
        return await self._ai(f"Traduza para {lang} e responda só com a tradução:\n{text}") or self.text(text)

    def sentiment(self, ctx):
        text = self._normalize(getattr(ctx, "content", ""))
        good = sum(w in text for w in ("bom", "otimo", "legal", "obrigado", "amei", "good", "great", "love"))
        bad = sum(w in text for w in ("ruim", "pessimo", "odeio", "chato", "bad", "hate"))
        return "Positivo" if good > bad else "Negativo" if bad > good else "Neutro"

    def toxicity(self, ctx):
        return 90 if self.has_profanity(ctx) else 5

    # ---------------- loops and broadcasts ----------------
    def add_loop(self, seconds, func):
        self.loops.append((float(self.num(seconds)), func))

    def start_loops(self):
        if self._loops_started:
            return
        self._loops_started = True
        for seconds, func in self.loops:
            asyncio.ensure_future(self._run_loop(seconds, func))

    async def _run_loop(self, seconds, func):
        while True:
            await asyncio.sleep(max(1.0, seconds))
            try:
                await func(None)
            except Exception as exc:  # noqa: BLE001
                log.error("Loop error: %s", exc)

    def on_broadcast(self, name, func):
        self.broadcast_handlers.setdefault(str(name), []).append(func)

    async def broadcast(self, name, ctx=None):
        for func in self.broadcast_handlers.get(str(name), []):
            asyncio.ensure_future(func(ctx))
