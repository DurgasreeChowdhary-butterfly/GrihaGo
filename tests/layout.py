# Checks every main page for sideways scrolling and small buttons, with three services in the cart. Run with: SUITE=layout tests/run.sh
import os, sys
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
SHOTS = os.path.join(HERE, "screenshots"); os.makedirs(SHOTS, exist_ok=True)
failed, errors = [], []

def check(cond, name):
    print("PASS" if cond else "FAIL", name, flush=True)
    if not cond: failed.append(name)

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    p = browser.new_context(base_url="http://localhost:3000", viewport={"width": 390, "height": 844}).new_page(); p.set_default_timeout(8000)
    p.on("pageerror", lambda e: errors.append(f"{p.url}: {str(e)[:120]}"))
    shot = lambda n, full=False: p.screenshot(path=os.path.join(SHOTS, f"m-{n}.png"), full_page=full)
    settle = lambda: p.wait_for_load_state("networkidle")
    for path in ["electrical/fan-installation", "ac-services/ac-general-servicing", "plumbing/tap-replacement"]:
        p.goto(f"/services/{path}"); settle(); p.locator("#enquire").get_by_role("button", name="Add to Cart").click(); p.get_by_text("Added to your cart.").wait_for()

    small, off = [], []
    for w in (320, 360, 390, 768, 1024, 1440):
        p.set_viewport_size({"width": w, "height": 844})
        for path in ["/", "/cart", "/checkout", "/services", "/services/plumbing", "/services/ac-services/ac-general-servicing", "/services/pest-control/ant-control", "/account", "/faq", "/contact"]:
            p.goto(path); settle()
            if p.evaluate("document.documentElement.scrollWidth - window.innerWidth") > 1: off.append(f"{w} {path}")
            if w == 390: small += [f"{path}: {t}" for t in p.evaluate("""[...document.querySelectorAll('main button, main .btn, main .btn-ghost, main .pill, nav a, summary')].filter(e => { const r = e.getBoundingClientRect(); return r.height && r.height < 43.5 }).map(e => e.textContent.slice(0, 30))""")]
            if w in (768, 1440) and path in ("/", "/services", "/services/ac-services/ac-general-servicing"): shot(f"w{w}-{path.split('/')[-1] or 'home'}", path != "/services")
    check(not off, f"No sideways scrolling from 320 to 1440 px {off}")
    check(not small, f"Buttons are at least 44 px tall {small[:6]}")
    check(not errors, f"No browser errors {errors[:4]}")
    browser.close()
print(f"\n{len(failed)} failed"); sys.exit(1 if failed else 0)
