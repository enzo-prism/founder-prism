"""Check the public search representations and their relationship to the catalog."""
import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from xml.etree import ElementTree as ET

origin = (sys.argv[1] if len(sys.argv) > 1 else "https://founderprism.app").rstrip("/")
canonical = "https://founderprism.app"
catalog = json.loads((Path(__file__).resolve().parents[1] / "public/data/catalog.json").read_text())
ids = {clip["id"] for clip in catalog}
ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9", "v": "http://www.google.com/schemas/sitemap-video/1.1"}


def get(path, accept="text/html", method="GET"):
    req = Request(origin + path, method=method, headers={"Accept": accept, "User-Agent": "FounderPrism-Discovery-Check/1.0"})
    with urlopen(req, timeout=30) as res:
        return res.read().decode(), res.headers


class Page(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.tags = []
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))

    def values(self, tag, attr):
        return [a[attr] for t, a in self.tags if t == tag and attr in a]


def check_missing(path):
    try:
        get(path)
    except HTTPError as error:
        assert error.code == 404, (path, error.code)
    else:
        raise AssertionError("Expected a 404 from " + path)


sitemap = ET.fromstring(get("/sitemap.xml", "application/xml")[0])
entries = {entry.findtext("s:loc", namespaces=ns): entry for entry in sitemap}
assert len(entries) == len(sitemap)
assert set(url for url in entries if "?clip=" in url) == {f"{canonical}/?clip={clip_id}" for clip_id in ids}
for clip in catalog:
    entry = entries[f'{canonical}/?clip={clip["id"]}']
    if clip.get("poster"):
        for field in ("title", "description", "thumbnail_loc", "content_loc"):
            assert entry.findtext("v:video/v:" + field, namespaces=ns), (clip["id"], field)

directory = Page(get("/founders")[0])
assert ids == {href.split("=", 1)[1] for href in directory.values("a", "href") if href.startswith("/?clip=")}
assert "/founders" in Page(get("/")[0]).values("a", "href")
agent_guide = get("/llms.txt", "text/plain")[0]
assert canonical + "/llms-topics.txt" in agent_guide
topic_paths = re.findall(r"/topics-[a-z-]+\.md", get("/llms-topics.txt", "text/plain")[0])
assert len(topic_paths) == len(set(topic_paths)) > 0
indexed = []
for path in topic_paths:
    body, headers = get(path, "text/markdown")
    assert headers.get_content_type() == "text/markdown", path
    indexed.extend(re.findall(r"/\?clip=([\w-]+)\)", body))
assert set(indexed) == ids and len(indexed) == len(ids)
for clip in [next(c for c in catalog if c["seconds"] >= 30 and c["segments"]), next(c for c in catalog if c["seconds"] < 30)]:
    clip_id = clip["id"]
    path = "/?clip=" + clip_id
    html, _ = get(path + "&t=2")
    page = Page(html)
    schema = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', html, re.S)[1])
    assert schema["@type"] == "VideoObject" and schema["url"] == canonical + path
    assert ("potentialAction" in schema) == (clip["seconds"] >= 30)
    assert schema["contentUrl"] == entries[schema["url"]].findtext("v:video/v:content_loc", namespaces=ns)
    assert page.values("video", "src") == [schema["contentUrl"] + "#t=2"]
    assert any(a.get("rel") == "canonical" and a.get("href") == schema["url"] for t, a in page.tags if t == "link")
    assert any(a.get("type") == "module" and a.get("src") for t, a in page.tags if t == "script")
    assert not any(a.get("id") == "site-identity" for _, a in page.tags)
    body, headers = get("/clips/" + clip_id + ".md?t=2", "text/markdown")
    assert headers.get_content_type() == "text/markdown" and canonical + path in body
    assert headers.get("x-robots-tag") == "noindex"
check_missing("/?clip=not-a-real-clip")
check_missing("/clips/not-a-real-clip.md")
print(f"Verified {len(entries)} sitemap URLs, {len(ids)} discoverable clips, {len(topic_paths)} topic indexes, watch pages, timestamps, Markdown and 404s.")
