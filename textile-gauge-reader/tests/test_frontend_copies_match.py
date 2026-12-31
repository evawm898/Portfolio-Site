"""The page exists twice: the public copy at the repo root and the dev copy in frontend/, kept in step by hand.

#518 (wale direction detected and pre-selected) reached only the dev copy, and for eight weeks the public page went on
silently assuming "wales vertical" with nothing to say so. This holds the two together: the scripts may differ only in
the comments above CONFIG and in API_BASE_URL, and the page bodies only in the link at the top left. The stylesheets
are not held: their colours differ (README, "The public page catches up with the dev copy").
"""
from pathlib import Path

APP = Path(__file__).resolve().parents[1]
SITE = APP.parent


def _script_after_config(path: Path):
    lines = path.read_text(encoding="utf-8").splitlines()
    at = [i for i, line in enumerate(lines) if line.strip().startswith('API_BASE_URL: "')]
    assert len(at) == 1, f"{path.name}: expected one API_BASE_URL line, found {len(at)}"
    return lines[at[0] + 1:]


def _body(path: Path):
    lines = path.read_text(encoding="utf-8").splitlines()
    body = lines[lines.index("<body>"):]
    return [line for line in body if 'class="tgr-topbar__back"' not in line]


def test_scripts_differ_only_in_the_api_address():
    assert _script_after_config(SITE / "textile-gauge-reader.js") == _script_after_config(APP / "frontend" / "textile-gauge-reader.js")


def test_page_bodies_differ_only_in_the_back_link():
    assert _body(SITE / "textile-gauge-reader.html") == _body(APP / "frontend" / "index.html")
