"""
Builds the brazbot website for GitHub Pages.

The API reference and the examples gallery are generated from the source code, so the site
never goes out of date. Uses only the Python standard library (the package is never imported).

    python website/build.py --out _site
"""

import argparse
import ast
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE_SRC = Path(__file__).resolve().parent
PKG = ROOT / "brazbot"
EXAMPLES = ROOT / "examples"


def read_version() -> str:
    tree = ast.parse((PKG / "_version.py").read_text(encoding="utf-8"))
    for node in tree.body:
        if isinstance(node, ast.Assign) and getattr(node.targets[0], "id", "") == "__version__":
            return node.value.value
    return "0.0.0"


def signature(fn: ast.AST) -> str:
    """Rebuilds a readable signature (without `self`) from the AST."""
    a = fn.args
    parts = []
    positional = a.posonlyargs + a.args
    defaults = [None] * (len(positional) - len(a.defaults)) + list(a.defaults)
    for arg, default in zip(positional, defaults):
        if arg.arg in ("self", "cls"):
            continue
        text = arg.arg
        if arg.annotation is not None:
            text += f": {ast.unparse(arg.annotation)}"
        if default is not None:
            text += f" = {ast.unparse(default)}"
        parts.append(text)
    if a.vararg:
        parts.append("*" + a.vararg.arg)
    elif a.kwonlyargs:
        parts.append("*")
    for arg, default in zip(a.kwonlyargs, a.kw_defaults):
        text = arg.arg
        if arg.annotation is not None:
            text += f": {ast.unparse(arg.annotation)}"
        if default is not None:
            text += f" = {ast.unparse(default)}"
        parts.append(text)
    if a.kwarg:
        parts.append("**" + a.kwarg.arg)
    ret = f" -> {ast.unparse(fn.returns)}" if fn.returns is not None else ""
    prefix = "async " if isinstance(fn, ast.AsyncFunctionDef) else ""
    return f"{prefix}{fn.name}({', '.join(parts)}){ret}"


def public(name: str) -> bool:
    return not name.startswith("_") or name == "__init__"


def build_api() -> list:
    modules = []
    for path in sorted(PKG.glob("*.py")):
        if path.name in ("_version.py",):
            continue
        tree = ast.parse(path.read_text(encoding="utf-8"))
        mod = {
            "name": "brazbot" if path.stem == "__init__" else f"brazbot.{path.stem}",
            "file": f"brazbot/{path.name}",
            "doc": ast.get_docstring(tree) or "",
            "classes": [],
            "functions": [],
        }
        for node in tree.body:
            if isinstance(node, ast.ClassDef) and public(node.name):
                methods = []
                for item in node.body:
                    if isinstance(item, (ast.FunctionDef, ast.AsyncFunctionDef)) and public(item.name):
                        methods.append({
                            "name": item.name,
                            "sig": signature(item),
                            "doc": ast.get_docstring(item) or "",
                            "line": item.lineno,
                        })
                mod["classes"].append({
                    "name": node.name,
                    "bases": [ast.unparse(b) for b in node.bases],
                    "doc": ast.get_docstring(node) or "",
                    "line": node.lineno,
                    "methods": methods,
                })
            elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and public(node.name):
                mod["functions"].append({
                    "name": node.name,
                    "sig": signature(node),
                    "doc": ast.get_docstring(node) or "",
                    "line": node.lineno,
                })
        if mod["classes"] or mod["functions"] or path.stem == "__init__":
            modules.append(mod)
    return modules


def build_examples() -> list:
    out = []
    for path in sorted(EXAMPLES.glob("*.py")):
        code = path.read_text(encoding="utf-8")
        try:
            doc = ast.get_docstring(ast.parse(code)) or ""
        except SyntaxError:
            doc = ""
        title = path.stem.replace("example_", "").replace("_", " ").strip().capitalize()
        out.append({"file": path.name, "title": title, "doc": doc.split("\n\n")[0], "code": code})
    return out


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="_site")
    out = Path(parser.parse_args().out).resolve()
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)

    for name in ("index.html", "editor.html", "style.css", "editor.css", "app.js", "project.js",
                 "github.js", "editor.js", "manifest.webmanifest"):
        shutil.copy(SITE_SRC / name, out / name)
    shutil.copytree(SITE_SRC / "vendor", out / "vendor")
    shutil.copytree(
        SITE_SRC / "blocks",
        out / "blocks",
        ignore=shutil.ignore_patterns("runtime", "tests", "__pycache__"),
    )
    shutil.copy(ROOT / "logo" / "logo.webp", out / "logo.webp")
    shutil.copy(ROOT / "logo" / "logo-min.png", out / "logo.png")

    version = read_version()
    data = {"version": version, "api": build_api(), "examples": build_examples()}
    (out / "data.js").write_text(
        "window.BRAZBOT = " + json.dumps(data, ensure_ascii=False) + ";\n", encoding="utf-8"
    )
    html = (out / "index.html").read_text(encoding="utf-8").replace("{{VERSION}}", version)
    (out / "index.html").write_text(html, encoding="utf-8")
    editor = (out / "editor.html").read_text(encoding="utf-8").replace("{{VERSION}}", version)
    (out / "editor.html").write_text(editor, encoding="utf-8")
    (out / ".nojekyll").write_text("")
    (out / "404.html").write_text(html, encoding="utf-8")
    n_cls = sum(len(m["classes"]) for m in data["api"])
    print(f"Site built in {out}: v{version}, {len(data['api'])} modules, {n_cls} classes, "
          f"{len(data['examples'])} examples")


if __name__ == "__main__":
    main()
