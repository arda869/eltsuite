"""Render the design boards to PNG previews.

Every element with data-shot="name" becomes previews/name.png, and each board also gets a
full-page image, previews/board-<file>.jpg. Run from anywhere:
    python3 docs/design/2026-12-wishes/render.py [board.html ...]
Needs Python Playwright and a local Chrome or Chromium.
"""
import pathlib, sys
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
BOARDS = HERE / 'boards'
OUT = HERE / 'previews'


def main(names):
    OUT.mkdir(exist_ok=True)
    files = [BOARDS / n for n in names] if names else sorted(BOARDS.glob('*.html'))
    with sync_playwright() as p:
        try:
            browser = p.chromium.launch(channel='chrome')
        except Exception:
            browser = p.chromium.launch()
        page = browser.new_page(viewport={'width': 1600, 'height': 1000}, device_scale_factor=1)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        for f in files:
            page.goto(f.as_uri())
            page.evaluate('document.fonts.ready')
            page.wait_for_timeout(250)
            page.screenshot(path=str(OUT / f'board-{f.stem}.jpg'), full_page=True, type='jpeg', quality=82)
            for el in page.query_selector_all('[data-shot]'):
                el.screenshot(path=str(OUT / f"{el.get_attribute('data-shot')}.png"))
            print('rendered', f.name, *(['ERRORS:'] + errors if errors else []))
            errors.clear()
        browser.close()


if __name__ == '__main__':
    main(sys.argv[1:])
