"""Loads a bot.py generated from the blocks and runs every command and event with a fake Discord.

    python website/blocks/tests/run_generated.py path/to/bot.py

Fails when the file does not load or a block raises an error.
"""
import asyncio
import logging
import os
import runpy
import sys

os.environ.setdefault("DISCORD_GUILD_ID", "111111111111111111")
os.environ["BLOCORD_DATA_FILE"] = os.path.join(os.path.dirname(os.path.abspath(sys.argv[1])), "blocord_data_test.json")

calls = []


async def fake_request(method, endpoint, **kwargs):
    calls.append((method, endpoint))
    if method == "GET" and endpoint.endswith("/commands"):
        return [{"id": "999", "name": "teste"}]
    if method == "GET" and "/messages" in endpoint:
        return [{"id": "1", "content": "oi", "author": {"username": "ana"}}, {"id": "2", "content": "tudo bem", "author": {"username": "bia"}}]
    if method == "GET" and endpoint.endswith("/roles"):
        return [{"id": "111111111111111111", "permissions": "8"}]
    if method == "GET" and "/threads/active" in endpoint:
        return {"threads": [{"name": "t1"}]}
    if method == "GET":
        return {"id": "123456789012345678", "type": 2, "guild_id": "111111111111111111", "roles": [], "owner_id": "0"}
    return {"id": "1", "token": "tok", "code": "abc"}


class _Count(logging.Handler):
    def __init__(self):
        super().__init__(logging.ERROR)
        self.records = []

    def emit(self, record):
        self.records.append(record.getMessage())


def main(path):
    counter = _Count()
    logging.getLogger("brazbot").addHandler(counter)
    # No network here: YouTube search and the voice connection are faked
    import brazbot.channels
    import brazbot.music

    async def no_tracks(*a, **k):
        return []

    async def no_voice(self, *a, **k):
        return None

    brazbot.music.YTDLSource.extract_tracks = staticmethod(no_tracks)
    brazbot.channels.VoiceChannel.connect = no_voice
    mod = runpy.run_path(path, run_name="blocks_test")
    bot, rt = mod["bot"], mod["rt"]
    errors = []
    rt.on_error = lambda exc: errors.append(repr(exc))
    bot.http.request = fake_request
    bot.application_id = "222222222222222222"
    bot.user = {"id": "333333333333333333", "username": "bot"}
    for vc in ("change_presence",):
        async def fake_presence(*a, **k):
            calls.append(("GATEWAY", "presence"))
        setattr(bot, vc, fake_presence)

    async def run():
        member = {"user": {"id": "444444444444444444", "username": "ana"}, "permissions": "8"}
        await bot.process_message({"op": 0, "s": 1, "t": "READY", "d": {"session_id": "s", "user": bot.user,
                                                                         "application": {"id": bot.application_id}}})
        names = list(bot.command_handler.commands)
        for i, name in enumerate(names):
            await bot.command_handler.handle_command({"d": {
                "type": 2, "id": str(10 + i), "token": "tk", "application_id": bot.application_id,
                "guild_id": "111111111111111111", "channel_id": "555555555555555555", "member": member,
                "data": {"name": name, "options": []}}})
            await bot.command_handler.handle_command({"d": {
                "id": str(100 + i), "content": f"!{name} a b", "channel_id": "555555555555555555",
                "guild_id": "111111111111111111", "author": member["user"], "member": member}})
        await bot.process_message({"op": 0, "s": 2, "t": "MESSAGE_CREATE", "d": {
            "id": "7", "content": "ola idiota", "channel_id": "555555555555555555", "guild_id": "111111111111111111",
            "author": member["user"], "mentions": [{"id": "333333333333333333"}]}})
        await bot.process_message({"op": 0, "s": 3, "t": "GUILD_MEMBER_ADD", "d": dict(member, guild_id="111111111111111111")})
        for cid in list(bot.component_callbacks):
            await bot.process_message({"op": 0, "s": 4, "t": "INTERACTION_CREATE", "d": {
                "type": 3, "id": "8", "token": "tk", "guild_id": "111111111111111111",
                "channel_id": "555555555555555555", "member": member, "data": {"custom_id": cid}}})
        for name, funcs in rt.broadcast_handlers.items():
            await rt.broadcast(name)
        for _, func in rt.loops:
            await func(None)
        await asyncio.sleep(0.5)
        return names

    names = asyncio.run(asyncio.wait_for(run(), 120))
    errors += counter.records
    print(f"{path}: {len(names)} commands, {len(calls)} Discord calls, {len(errors)} errors")
    for e in errors[:20]:
        print("  ERROR", e)
    try:
        os.remove(os.environ["BLOCORD_DATA_FILE"])
    except OSError:
        pass
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))
