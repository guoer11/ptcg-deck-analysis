import re, time
from urllib.parse import urlsplit, parse_qs
from playwright.sync_api import sync_playwright

HOST = "players.pokemon-card.com"
EVENT = "1170490"
URL = f"https://{HOST}/event/detail/{EVENT}/result"
blocked = []
responses = []
def official(url):
    return urlsplit(url).hostname == HOST
def detail(url):
    u = urlsplit(url)
    return official(url) and u.path == "/event_result_detail_search" and parse_qs(u.query).get("event_holding_id") == [EVENT]
def observe(response):
    if not official(response.url):
        return
    if response.status in (401, 403, 429, 503) or response.headers.get("cf-mitigated", "").lower() == "challenge":
        blocked.append(response.status)
    if detail(response.url):
        responses.append(response)
def check(page):
    if blocked:
        raise RuntimeError("Official access denied/challenged: HTTP " + str(blocked[0]) + "; stop without retry")
    if not official(page.url):
        raise RuntimeError("Unexpected navigation; stop")
    title = page.title()
    if re.search(r"just a moment|attention required|access denied|security verification", title, re.I):
        raise RuntimeError("Security verification page; stop without retry")
    if page.locator("iframe[src*='challenges.cloudflare.com'],#challenge-form,#cf-challenge-running").count():
        raise RuntimeError("Security verification detected; stop without retry")
def receive(page, expected_offset, start):
    deadline = time.monotonic() + 15
    while len(responses) <= start and time.monotonic() < deadline:
        check(page)
        page.wait_for_timeout(250)
    check(page)
    if len(responses) <= start:
        raise RuntimeError("No official result XHR during ordinary navigation; stop")
    r = responses[start]
    q = parse_qs(urlsplit(r.url).query)
    if q.get("offset") != [str(expected_offset)]:
        raise RuntimeError("Unexpected offset; stop")
    if r.status != 200:
        raise RuntimeError(f"Result HTTP {r.status}; stop without retry")
    if "application/json" not in r.headers.get("content-type","").lower():
        raise RuntimeError("Result not JSON; stop")
    data = r.json()
    check(page)
    if data.get("code") != 200 or data.get("count") != 16 or not isinstance(data.get("results"), list) or len(data["results"]) != 8:
        raise RuntimeError("Unexpected result schema/count; stop")
    rows = data["results"]
    if not all(isinstance(x.get("player_id"),str) and re.fullmatch(r"[0-9]{10}",x["player_id"]) and type(x.get("rank")) is int and x["rank"] > 0 and isinstance(x.get("deck_id"),str) and re.fullmatch(r"[A-Za-z0-9]{6}(?:-[A-Za-z0-9]{6}){2}",x["deck_id"]) for x in rows):
        raise RuntimeError("Unexpected row schema; stop")
    print(f"Official result page offset={expected_offset}: HTTP {r.status}, rows={len(rows)}, count={data['count']}",flush=True)
    return rows
def run():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=False)
        try:
            page=browser.new_page(accept_downloads=False)
            page.on("response",observe)
            # Stop any subsequent official traffic after a detected denial. No retries,
            # custom headers, logins, proxy, stealth, or direct API requests.
            page.route("**/*",lambda route: route.abort() if blocked and official(route.request.url) else route.continue_())
            doc=page.goto(URL,wait_until="domcontentloaded",timeout=30000)
            print(f"Official document HTTP {doc.status if doc else 'unknown'}",flush=True)
            check(page)
            if not doc or doc.status != 200:
                raise RuntimeError("Document unsuccessful; stop")
            first=receive(page,0,0)
            # Wait for the normal UI, then click a single unambiguous visible control.
            deadline=time.monotonic()+10
            next_control=None
            while time.monotonic()<deadline:
                check(page)
                for loc in [page.get_by_role("button",name=re.compile(r"次のページ")),page.get_by_role("link",name=re.compile(r"次のページ")),page.get_by_text("次のページ",exact=True),page.get_by_role("button",name="2",exact=True),page.get_by_role("link",name="2",exact=True)]:
                    visible=[x for x in loc.all() if x.is_visible() and x.is_enabled()]
                    if len(visible)==1:
                        next_control=visible[0]
                        break
                if next_control:
                    break
                page.wait_for_timeout(250)
            if next_control is None:
                raise RuntimeError("First page obtained; next-page control not uniquely found; stop")
            check(page)
            start=len(responses)
            next_control.click(timeout=5000)
            second=receive(page,8,start)
            all_rows=first+second
            if len({x["player_id"] for x in all_rows}) != 16:
                raise RuntimeError("Duplicate player IDs; stop")
            check(page)
            print("PASS: genuine official result JSON, 16/16 rows, 2 pages, 16 unique IDs, 16 deck codes",flush=True)
            print("Aggregate counts only; no player data saved, no database access.",flush=True)
        finally:
            browser.close()
if __name__ == "__main__":
    try:
        run()
    except Exception as e:
        # Playwright exception text can contain page content or URLs: report class only.
        print("STOP: "+(str(e) if isinstance(e,RuntimeError) else type(e).__name__),flush=True)
        raise SystemExit(1)
