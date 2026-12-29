# Books a service on a phone-sized touch screen, from the home page to the confirmation. Run with: SUITE=mobile tests/run.sh
import os, re, sys, time
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
SHOTS = os.path.join(HERE, "screenshots"); os.makedirs(SHOTS, exist_ok=True)
failed, errors = [], []

def check(cond, name):
    print("PASS" if cond else "FAIL", name, flush=True)
    if not cond: failed.append(name)
def otp(phone):
    for _ in range(40):
        m = re.findall(rf"\[OTP test mode\] {phone}: (\d{{6}})", open(os.path.join(HERE, "server.log")).read())
        if m: return m[-1]
        time.sleep(0.25)
    raise AssertionError("no OTP in server log")

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    ctx = browser.new_context(base_url="http://localhost:3000", viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, device_scale_factor=2)
    p = ctx.new_page(); p.set_default_timeout(8000)
    p.on("pageerror", lambda e: errors.append(f"{p.url}: {str(e)[:120]}"))
    shot = lambda n, full=False: p.screenshot(path=os.path.join(SHOTS, f"m-{n}.png"), full_page=full)
    on_screen = lambda loc: (lambda b: b is not None and b["y"] >= 0 and b["y"] + b["height"] <= 844)(loc.bounding_box())
    settle = lambda: p.wait_for_load_state("networkidle")

    p.goto("/"); settle(); shot("home"); shot("home-full", True)
    check(on_screen(p.get_by_role("link", name="Book a Service")), "Home: main button is on the first screen")
    check(on_screen(p.get_by_role("navigation", name="Main").get_by_role("link", name="Bookings")), "Home: bottom navigation is visible")
    p.get_by_role("button", name="Add to cart, Fan installation").tap()
    bar = p.get_by_role("link", name=re.compile("in your cart")); bar.wait_for()
    check("1 service in your cart" in bar.inner_text(), "Home: adding from a card shows the cart bar")

    p.get_by_role("link", name="AC not cooling").tap(); p.wait_for_url("**/ac-cooling-issue-diagnosis"); settle(); shot("inspection", True)
    check("Visit fee" in p.get_by_test_id("price").inner_text(), "Problem shortcut opens the matching service")

    p.goto("/services?q=ac+repair"); settle(); check(p.get_by_test_id("service-card").count() >= 10, "Search: 'ac repair' finds AC services")
    p.goto("/services?bookable=1"); settle(); shot("services")
    check(p.get_by_test_id("service-card").count() == 38, "Book a Service lists only bookable services")
    p.get_by_role("button", name="Plumbing").tap(); check(p.get_by_test_id("service-card").count() == 11, "Services: category pill filters the list")

    p.goto("/services/ac-services/ac-general-servicing"); settle(); shot("detail"); shot("detail-full", True)
    box = p.locator("#enquire"); book = box.get_by_role("button", name="Book Now")
    check(on_screen(book), "Service: price and Book Now stay on screen")
    box.get_by_role("button", name="More").tap(); check(box.get_by_label("Quantity").input_value() == "2", "Service: quantity stepper")
    check("₹1,198" in box.locator(".dock").inner_text(), "Service: bar shows the total for the quantity")
    book.tap(); p.wait_for_url("**/cart"); p.get_by_test_id("total").wait_for(); shot("cart"); shot("cart-full", True)
    p.get_by_role("link", name="Checkout", exact=True).tap(); p.wait_for_url("**/checkout")

    nxt = p.locator(".dock button"); nxt.wait_for(); settle(); shot("checkout")
    check(nxt.inner_text() == "Next: contact", "Checkout: bar names the next step")
    p.get_by_label("Mobile number").fill("9876500077"); p.get_by_role("button", name="Send code").tap(); p.get_by_label("Verification code").wait_for()
    code = otp("9876500077"); p.get_by_label("Verification code").fill("000000" if code != "000000" else "111111"); p.get_by_role("button", name="Verify", exact=True).tap()
    err = p.get_by_text("That code is incorrect"); err.wait_for(); check(on_screen(err), "Checkout: a wrong code shows an error on screen")
    p.get_by_label("Verification code").fill(code); p.get_by_role("button", name="Verify", exact=True).tap(); p.get_by_text("Verified: +91 9876500077").wait_for()
    p.get_by_label("Full name").fill("Phone Customer"); check(nxt.inner_text() == "Next: address", "Checkout: moves on to address")
    p.locator("#step-address select").first.select_option(label="Royal Nagar")
    p.get_by_label("House / flat number").fill("Flat 302"); p.get_by_label("Street").fill("Second Cross"); p.get_by_label("PIN code").fill("517501")
    check(nxt.inner_text() == "Next: time", "Checkout: moves on to time")
    nxt.tap(); p.wait_for_timeout(700)
    # A slow reply for the first date must not replace the times of the second.
    n = {"i": 0}
    def slow(route):
        n["i"] += 1
        if n["i"] == 1: time.sleep(1); route.fulfill(json={"slots": ["00:00 - 01:00"]})
        else: route.continue_()
    p.route("**/api/slots?trade=electrical*", slow)
    for trade in ["electrical", "ac"]:
        f = p.get_by_test_id(f"visit-{trade}"); chips = f.get_by_role("group", name="Next few days").get_by_role("button")
        if trade == "electrical": chips.nth(1).tap()
        chips.nth(2).tap(); f.get_by_role("button", name="11:00 - 13:00").tap()
    p.wait_for_timeout(1300); check(p.get_by_text("00:00 - 01:00").count() == 0, "Checkout: a late reply cannot show another date's times")
    p.locator("#step-time").scroll_into_view_if_needed(); shot("checkout-time"); shot("checkout-full", True)
    check(nxt.inner_text() == "Next: confirm", "Checkout: moves on to confirm")
    nxt.tap(); p.wait_for_timeout(700); p.get_by_role("checkbox").check(); shot("checkout-confirm")
    p.locator("#step-confirm label").last.scroll_into_view_if_needed()
    p.get_by_label(re.compile("Pay after service")).check(); check(nxt.inner_text() == "Confirm Booking", "Checkout: bar becomes the final button")
    nxt.tap(); p.wait_for_url(re.compile("/booking/GRH-"), timeout=15000); p.get_by_text("Booking confirmed").first.wait_for(); settle(); shot("booking", True)
    check(True, "Booking placed from a phone")

    check(not errors, f"No browser errors {errors[:4]}")
    browser.close()
print(f"\n{len(failed)} failed"); sys.exit(1 if failed else 0)
