"""Regression tests for bugs fixed in brazbot 2.0.0 (events, rate limits, commands, Gateway)."""

import asyncio
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from brazbot import Bot  # noqa: E402
from brazbot.http import HTTPClient, compute_route_key  # noqa: E402


class FakeWS:
    def __init__(self):
        self.closed = False
        self.close_code = None
        self.sent = []

    async def close(self, code=1000):
        self.closed = True
        self.close_code = code

    async def send_json(self, data):
        self.sent.append(data)


def run(coro):
    return asyncio.run(coro)


class TestEventsFireOnce(unittest.TestCase):
    def test_each_listener_runs_once(self):
        bot = Bot(token="x", command_prefix="!")
        calls = []

        @bot.event
        async def on_message_create(d):
            calls.append("message")

        @bot.event
        async def on_ready(d):
            calls.append("ready")

        @bot.event
        async def on_interaction_create(d):
            calls.append("interaction")

        async def main():
            await bot.process_message({"op": 0, "s": 1, "t": "MESSAGE_CREATE",
                                       "d": {"content": "hi", "channel_id": "1", "author": {"id": "2"}}})
            await bot.process_message({"op": 0, "s": 2, "t": "INTERACTION_CREATE",
                                       "d": {"type": 2, "id": "1", "token": "t", "data": {"name": "nope"}}})
            await bot.process_message({"op": 0, "s": 3, "t": "READY",
                                       "d": {"session_id": "s", "user": {"id": "1"}}})
            await asyncio.sleep(0.05)

        run(main())
        self.assertEqual(sorted(calls), ["interaction", "message", "ready"])

    def test_raw_event_name_still_works(self):
        bot = Bot(token="x")
        calls = []
        bot.event_handler.register("GUILD_ROLE_CREATE", lambda d: calls.append(d))
        run(bot.event_handler.handle_event({"t": "GUILD_ROLE_CREATE", "d": 1}))
        self.assertEqual(calls, [1])


class TestRateLimitBuckets(unittest.TestCase):
    def test_minor_ids_do_not_merge_channels(self):
        http = HTTPClient("x")
        k1 = compute_route_key("DELETE", "/channels/111111111111111111/messages/222222222222222222")
        k2 = compute_route_key("DELETE", "/channels/333333333333333333/messages/222222222222222222")
        http._route_to_bucket_hash[k1] = "abc"
        http._route_to_bucket_hash[k2] = "abc"
        self.assertIsNot(http._get_bucket(k1), http._get_bucket(k2))
        self.assertIn("111111111111111111", http._get_bucket(k1).key)


class TestCommands(unittest.TestCase):
    def test_command_errors_reach_on_command_error(self):
        bot = Bot(token="x", command_prefix="!")
        seen = []

        @bot.command()
        async def boom(ctx):
            raise ValueError("bad")

        @bot.event
        async def on_command_error(ctx, error):
            seen.append(type(error).__name__)

        run(bot.command_handler.handle_command(
            {"d": {"content": "!boom", "channel_id": "1", "author": {"id": "2"}}}))
        self.assertEqual(seen, ["ValueError"])

    def test_autocomplete_inside_subcommand(self):
        bot = Bot(token="x")
        got = []

        async def handler(interaction):
            got.append(interaction["id"])

        bot.command_handler.autocomplete_functions[("music play", "song")] = handler
        run(bot.command_handler.handle_autocomplete({
            "id": "9", "data": {"name": "music", "options": [
                {"type": 1, "name": "play", "options": [{"name": "song", "value": "a", "focused": True}]}]}}))
        self.assertEqual(got, ["9"])

    def test_changes_to_choices_are_detected(self):
        bot = Bot(token="x")
        handler = bot.command_handler
        local = [{"name": "color", "type": 1, "description": "d", "options": [
            {"name": "c", "description": "x", "type": 3, "required": True,
             "choices": [{"name": "red", "value": "red"}]}]}]
        remote = [{"id": "1", "name": "color", "type": 1, "description": "d", "options": [
            {"name": "c", "description": "x", "type": 3, "required": True,
             "choices": [{"name": "blue", "value": "blue"}]}]}]
        self.assertTrue(handler.commands_changed(local, remote))
        self.assertFalse(handler.commands_changed(local, [dict(local[0], id="1")]))


class TestGateway(unittest.TestCase):
    def test_reconnect_keeps_session_resumable(self):
        bot = Bot(token="x")
        bot._ws = FakeWS()
        run(bot.process_message({"op": 7, "d": None}))
        self.assertEqual(bot._ws.close_code, 4000)

    def test_missing_heartbeat_ack_closes_socket(self):
        bot = Bot(token="x")
        bot.heartbeat_interval = 10  # ms
        ws = FakeWS()
        run(asyncio.wait_for(bot.send_heartbeat(ws), 2))
        self.assertTrue(ws.closed)
        self.assertEqual(ws.close_code, 4000)



class TestReadmeSnippets(unittest.TestCase):
    def test_python_snippets_in_readme_run(self):
        import re

        readme = (Path(__file__).resolve().parent.parent / "README.md").read_text(encoding="utf-8")
        blocks = [b for b in re.findall(r"```\n(.*?)```", readme, re.S) if "from brazbot" in b]
        self.assertGreaterEqual(len(blocks), 2)
        for code in blocks:
            exec(compile(code, "README.md", "exec"), {"__name__": "readme_snippet"})


class TestWebsite(unittest.TestCase):
    def test_site_builds_with_api_and_examples(self):
        import json
        import subprocess
        import tempfile

        root = Path(__file__).resolve().parent.parent
        with tempfile.TemporaryDirectory() as tmp:
            subprocess.run([sys.executable, str(root / "website" / "build.py"), "--out", tmp], check=True,
                           capture_output=True)
            data_js = (Path(tmp) / "data.js").read_text(encoding="utf-8")
            data = json.loads(data_js[len("window.BRAZBOT = "):].rstrip().rstrip(";"))
            self.assertTrue(data["version"])
            self.assertIn("brazbot.bot", [m["name"] for m in data["api"]])
            self.assertGreaterEqual(len(data["examples"]), 20)
            self.assertIn(data["version"], (Path(tmp) / "index.html").read_text(encoding="utf-8"))
            editor = (Path(tmp) / "editor.html").read_text(encoding="utf-8")
            self.assertNotIn("{{VERSION}}", editor)
            for asset in ("project.js", "github.js", "editor.js", "vendor/codemirror.bundle.js", "vendor/jszip.min.js"):
                self.assertTrue((Path(tmp) / asset).is_file(), asset)
            blocks = (Path(tmp) / "blocks" / "index.html").read_text(encoding="utf-8")
            self.assertNotIn("firebase", blocks.lower())
            for asset in ("blocks/js/app.js", "blocks/js/github-panel.js", "blocks/js/python-runtime.js", "blocks/wiki.html"):
                self.assertTrue((Path(tmp) / asset).is_file(), asset)
            self.assertFalse((Path(tmp) / "blocks" / "tests").exists())

    def test_blocks_runtime_bundle_is_up_to_date(self):
        root = Path(__file__).resolve().parent.parent / "website" / "blocks"
        runtime = (root / "runtime" / "blocord_runtime.py").read_text(encoding="utf-8")
        bundle = (root / "js" / "python-runtime.js").read_text(encoding="utf-8")
        prefix = "export const RUNTIME_PY = "
        self.assertIn(prefix, bundle)
        self.assertEqual(json.loads(bundle.split(prefix, 1)[1].strip().rstrip(";")), runtime,
                         "run website/blocks/runtime/build_runtime_js.py")


if __name__ == "__main__":
    unittest.main()
