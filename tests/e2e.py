import hashlib, hmac, json, os, re, subprocess, sys, time, traceback, datetime
from playwright.sync_api import sync_playwright

B = "http://localhost:3000"
DB = os.environ["DATABASE_URL"]
HERE = os.path.dirname(os.path.abspath(__file__))
SHOTS = os.path.join(HERE, "screenshots"); os.makedirs(SHOTS, exist_ok=True)
results = []

def sql(s):
    return subprocess.check_output(["psql", DB, "-Atc", s], text=True).strip()
def sig(data, secret):
    return hmac.new(secret.encode(), data.encode(), hashlib.sha256).hexdigest()
def check(cond, msg="assertion failed"):
    if not cond: raise AssertionError(msg)
def step(name):
    def deco(fn):
        try:
            fn(); results.append((name, "PASS", "")); print("PASS", name, flush=True)
        except Exception as e:
            results.append((name, "FAIL", str(e).split("\n")[0][:300])); print("FAIL", name, "->", str(e)[:900], flush=True)
        return fn
    return deco
def otp(phone):
    for _ in range(40):
        m = re.findall(rf"\[OTP test mode\] {phone}: (\d{{6}})", open(os.path.join(HERE, "server.log")).read())
        if m: return m[-1]
        time.sleep(0.25)
    raise AssertionError("no OTP in server log")

RZP = """
window.__payMode = window.__payMode || 'success';
window.Razorpay = class { constructor(o){this.o=o;this.h={}} on(e,f){this.h[e]=f}
  async open(){ window.__lastOrder=this.o.order_id;
    if ((sessionStorage.getItem('payMode')||'success')==='fail') { this.h['payment.failed'] && this.h['payment.failed']({}); return; }
    const pid='pay_'+this.o.order_id; const s=await window.__sign(this.o.order_id+'|'+pid);
    window.__lastVerify={razorpay_order_id:this.o.order_id,razorpay_payment_id:pid,razorpay_signature:s};
    this.o.handler(window.__lastVerify); } };
"""

pw = sync_playwright().start()
browser = pw.chromium.launch()
errors = []
def new_ctx(w=1280, h=900, stub=True):
    c = browser.new_context(viewport={"width": w, "height": h}, base_url=B)
    if stub:
        c.expose_function("__sign", lambda d: sig(d, "test-key-secret"))
        c.add_init_script(RZP)
    p = c.new_page()
    p.set_default_timeout(8000)
    p.on("pageerror", lambda e: errors.append(f"[after {results[-1][0] if results else 0}] {p.url}: {str(e)[:60]}"))
    return c, p

cust_ctx, page = new_ctx()
admin_ctx, admin = new_ctx()
state = {}

def fetch(p, path, body=None, method=None):
    return p.evaluate("""async ([path, body, method]) => { const r = await fetch(path, {method: method || (body?'POST':'GET'), headers: body?{'content-type':'application/json'}:{}, body: body?JSON.stringify(body):undefined});
      const t = await r.text(); let j; try { j = JSON.parse(t) } catch { j = t } return {status: r.status, body: j} }""", [path, body, method])
def shot(p, name, full=True):
    p.screenshot(path=os.path.join(SHOTS, name + ".png"), full_page=full)
def field(scope, label):
    return scope.locator(f"label:has(> span:text-is('{label}'))").locator("input, select, textarea")
def admin_login(p, email="owner@test.local", pwd="test-password-123"):
    p.goto("/admin/login"); p.get_by_label("Email").fill(email); p.get_by_label("Password").fill(pwd)
    p.get_by_role("button", name="Sign in").click(); p.wait_for_load_state("networkidle")
def admin_add(resource, values, checks=()):
    admin.goto(f"/admin/m/{resource}"); form = admin.locator("form.card").first
    for label, v in values.items():
        el = field(form, label)
        if el.evaluate("e => e.tagName") == "SELECT": el.select_option(label=v)
        else: el.fill(v)
    for label, v in checks: field(form, label).set_checked(v)
    form.get_by_role("button", name="Save").click(); admin.wait_for_url(re.compile(r"(saved|error)="))
    check("saved=1" in admin.url, f"admin save {resource}: {admin.url}")

@step("Admin: login required, wrong password rejected, owner can sign in")
def _():
    admin.goto("/admin"); admin.wait_for_url("**/admin/login")
    check(admin.get_by_text("Dashboard").count() == 0)
    admin_login(admin, pwd="wrong-password-xx"); check("error=1" in admin.url)
    admin_login(admin); check(admin.url.rstrip("/").endswith("/admin"), admin.url)

@step("Admin: add technicians and a coupon from the dashboard")
def _():
    admin_add("technicians", {"Name": "Test Electrician", "Phone": "9000000001", "Skills (e.g. electrical, ac)": "electrical"})
    admin_add("technicians", {"Name": "Test AC Tech", "Phone": "9000000002", "Skills (e.g. electrical, ac)": "ac"})
    admin_add("technicians", {"Name": "Test Plumber", "Phone": "9000000003", "Skills (e.g. electrical, ac)": "plumbing"})
    admin_add("coupons", {"Code": "SAVE10", "Type": "percent", "Value (% or ₹)": "10", "Minimum order ₹": "500", "Maximum discount ₹": "150"})

@step("01 Browse services: home, listing, search, detail")
def _():
    page.goto("/"); check("Complete Home Care" in page.locator("h1").inner_text()); shot(page, "home-desktop")
    page.goto("/services"); check(page.get_by_test_id("service-card").count() >= 80)
    page.get_by_label("Search services").fill("fan"); n = page.get_by_test_id("service-card").count(); check(1 <= n <= 6, f"search results {n}")
    page.get_by_label("Search services").fill("zzzz"); check(page.get_by_text("No services match").is_visible(), "no empty search state")
    page.goto("/services/ac-services/ac-general-servicing"); check("599" in page.get_by_test_id("price").inner_text()); shot(page, "detail-desktop")

@step("Empty states: cart, checkout, account signed out")
def _():
    page.goto("/cart"); page.get_by_text("Your cart is empty").wait_for()
    page.goto("/checkout"); page.get_by_text("Your cart is empty").wait_for()
    page.goto("/account"); page.get_by_label("Mobile number").wait_for()

@step("02 Add electrical service to cart")
def _():
    page.goto("/services/electrical/fan-installation"); page.locator("#enquire").get_by_role("button", name="Add to Cart").click()
    page.get_by_test_id("cart-count").wait_for(); check(page.get_by_test_id("cart-count").inner_text() == "1")

@step("03 Add AC service with options")
def _():
    page.goto("/services/ac-services/ac-general-servicing")
    page.locator("#enquire").get_by_label("Capacity").select_option(label="2 ton and above (+₹100)"); check("699" in page.get_by_test_id("price").inner_text())
    page.locator("#enquire").get_by_role("button", name="Add to Cart").click(); page.wait_for_timeout(200); check(page.get_by_test_id("cart-count").inner_text() == "2")

@step("04 Add plumbing service; cart survives reload")
def _():
    page.goto("/services/plumbing/tap-replacement"); page.locator("#enquire").get_by_role("button", name="Add to Cart").click(); page.wait_for_timeout(200)
    page.goto("/cart"); page.get_by_test_id("cart-line").nth(2).wait_for(); page.reload(); page.get_by_test_id("cart-line").nth(2).wait_for()
    check(page.get_by_test_id("cart-line").count() == 3)
    check("3 visits" in page.locator("aside").inner_text(), "visit grouping notice missing")
    check("1,197" in page.get_by_test_id("total").inner_text(), page.get_by_test_id("total").inner_text())  # 249+699+199 + 50 plumbing minimum-visit top-up

@step("05 Edit quantity, add instructions, remove and re-add")
def _():
    page.goto("/cart"); page.get_by_label("Increase Fan installation").click()
    page.wait_for_function("document.querySelector('[data-testid=total]').textContent.includes('1,446')")
    page.get_by_test_id("cart-line").filter(has_text="Fan installation").get_by_label("Special instructions").fill("Ladder needed")
    page.get_by_test_id("cart-line").filter(has_text="Tap replacement").get_by_role("button", name="Remove").click()
    page.wait_for_function("document.querySelectorAll('[data-testid=cart-line]').length === 2")
    page.goto("/services/plumbing/tap-replacement"); page.locator("#enquire").get_by_role("button", name="Add to Cart").click(); page.wait_for_timeout(200)
    page.goto("/cart"); page.get_by_test_id("cart-line").nth(2).wait_for()

@step("05b Change options on a cart line replaces it instead of duplicating")
def _():
    page.goto("/cart"); line = page.get_by_test_id("cart-line").filter(has_text="AC general servicing"); line.get_by_role("link", name="Change options").click()
    box = page.locator("#enquire"); box.get_by_role("button", name="Update cart").wait_for()
    cap = box.get_by_label("Capacity"); check(cap.locator("option:checked").inner_text().startswith("2 ton"), "saved option not preselected")
    cap.select_option(label="Up to 1.5 ton"); box.get_by_role("button", name="Save and view cart").click(); page.wait_for_url("**/cart")
    page.wait_for_function("document.querySelectorAll('[data-testid=cart-line]').length === 3")
    check("Up to 1.5 ton" in line.inner_text())
    line.get_by_role("link", name="Change options").click(); box.get_by_role("button", name="Update cart").wait_for()
    box.get_by_label("Capacity").select_option(label="2 ton and above (+₹100)"); box.get_by_role("button", name="Save and view cart").click(); page.wait_for_url("**/cart")
    page.wait_for_function("document.querySelectorAll('[data-testid=cart-line]').length === 3")

@step("06 Apply coupon; invalid coupon shows an error")
def _():
    page.goto("/cart"); page.get_by_label("Coupon code").fill("NOPE"); page.get_by_role("button", name="Apply").click(); page.get_by_text("This coupon is not valid.").wait_for()
    page.get_by_label("Coupon code").fill("save10"); page.get_by_role("button", name="Apply").click(); page.get_by_text("Discount (SAVE10)").wait_for()
    check("1,301.40" in page.get_by_test_id("total").inner_text(), page.get_by_test_id("total").inner_text())  # 1446 - 10%
    shot(page, "cart-desktop")

@step("07 Phone verification (wrong code rejected) and serviceable address validation")
def _():
    page.goto("/checkout"); page.get_by_label("Mobile number").fill("9876500001"); page.get_by_role("button", name="Send code").click()
    page.get_by_label("Verification code").wait_for(); code = otp("9876500001")
    page.get_by_label("Verification code").fill("000000" if code != "000000" else "111111"); page.get_by_role("button", name="Verify").click()
    page.get_by_text("That code is incorrect or has expired.").wait_for()
    page.get_by_label("Verification code").fill(code); page.get_by_role("button", name="Verify").click(); page.get_by_text("Verified: +91 9876500001").wait_for()
    page.get_by_label("Full name").fill("Test Customer"); field(page, "Area").select_option(label="Royal Nagar")
    page.get_by_label("House / flat number").fill("12-3"); page.get_by_label("Street").fill("First Cross"); page.get_by_label("PIN code").fill("560001")

@step("08 Select a date and slot for each visit")
def _():
    day = (datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=5.5))) + datetime.timedelta(days=2)).date().isoformat(); state["day"] = day
    for trade in ["electrical", "ac", "plumbing"]:
        f = page.get_by_test_id(f"visit-{trade}"); f.get_by_label("Preferred date").fill(day); f.get_by_role("button", name="09:00 - 11:00").click()

@step("Validation: PIN outside the area and unaccepted terms are refused")
def _():
    page.get_by_label(re.compile("Pay now online")).check()
    check(page.get_by_role("button", name="Pay Now").is_disabled(), "enabled without terms")
    page.get_by_role("checkbox").check(); page.get_by_role("button", name="Pay Now").click()
    page.get_by_text("PIN code 560001 is not in Royal Nagar").wait_for()
    check(sql("select count(*) from bookings") == "0")

@step("09+11 Complete checkout; payment failure leaves booking unpaid")
def _():
    page.get_by_label("PIN code").fill("517501"); page.evaluate("sessionStorage.setItem('payMode','fail')")
    bodies = []; page.on("request", lambda r: bodies.append(r.post_data_json) if r.url.endswith("/api/bookings") else None)
    shot(page, "checkout-desktop")
    page.get_by_role("button", name="Pay Now").click(); page.wait_for_url(re.compile(r"/booking/GRH-0001"), timeout=15000)
    state["body"] = bodies[-1]; state["code"] = "GRH-0001"
    page.get_by_test_id("status").wait_for(); check(page.get_by_test_id("status").inner_text() == "Payment pending", page.get_by_test_id("status").inner_text())
    check(sql("select status from payments") == "failed")

@step("10+13 Payment success and confirmation")
def _():
    page.evaluate("sessionStorage.setItem('payMode','success')")
    page.get_by_role("button", name=re.compile("^Pay Now")).click()
    page.wait_for_function("document.querySelector('[data-testid=due]')?.textContent === '₹0'")
    check(page.get_by_test_id("status").inner_text() in ("Technician assignment pending",), page.get_by_test_id("status").inner_text())
    state["verify"] = page.evaluate("window.__lastVerify")
    check(sql("select count(*) from payments where status='paid'") == "1"); shot(page, "confirmation-desktop")

@step("12 Duplicate orders and payments are prevented")
def _():
    r = fetch(page, "/api/bookings", state["body"]); check(r["status"] == 200 and r["body"]["duplicate"] and r["body"]["code"] == "GRH-0001", str(r))
    check(sql("select count(*) from bookings") == "1")
    r = fetch(page, "/api/payments/verify", {"code": "GRH-0001", **state["verify"]}); check(r["status"] == 200, str(r))
    r = fetch(page, "/api/payments/order", {"code": "GRH-0001"}); check(r["status"] == 400, str(r))
    bad = fetch(page, "/api/payments/verify", {"code": "GRH-0001", **state["verify"], "razorpay_signature": "0" * 64}); check(bad["status"] == 400, str(bad))
    amt = int(sql("select amount from payments limit 1"))
    raw = json.dumps({"event": "payment.captured", "payload": {"payment": {"entity": {"id": state["verify"]["razorpay_payment_id"], "order_id": state["verify"]["razorpay_order_id"], "amount": amt, "method": "upi"}}}})
    for i in range(2):
        r = admin_ctx.request.post("/api/payments/webhook", data=raw, headers={"x-razorpay-signature": sig(raw, "test-webhook-secret"), "x-razorpay-event-id": "evt_1", "content-type": "application/json"})
        check(r.status == 200, f"webhook {r.status}")
    check(r.json().get("duplicate") is True)
    r = admin_ctx.request.post("/api/payments/webhook", data=raw, headers={"x-razorpay-signature": "bad", "content-type": "application/json"}); check(r.status == 401)
    check(sql("select count(*) from payments where status='paid'") == "1" and sql("select count(*) from refunds") == "0")

@step("Security: other customers, anonymous users and foreign origins are refused")
def _():
    anon_ctx, anon = new_ctx()
    anon.goto("/booking/GRH-0001"); anon.get_by_text("Sign in to view your booking").wait_for()
    check(fetch(anon, "/api/payments/order", {"code": "GRH-0001"})["status"] == 401)
    check(anon_ctx.request.get("/admin/export/bookings", max_redirects=0).status in (302, 303, 307, 401, 403), "export open to anonymous")
    r = anon_ctx.request.post("/api/enquiry", data={"type": "contact", "name": "Xy", "phone": "9876543210", "message": "m"}, headers={"origin": "https://evil.example"}); check(r.status == 403, f"origin {r.status}")
    anon.goto("/account"); anon.get_by_label("Mobile number").fill("9876500002"); anon.get_by_role("button", name="Send code").click()
    anon.get_by_label("6-digit code").fill(otp("9876500002")); anon.get_by_role("button", name="Verify and sign in").click(); anon.get_by_role("button", name="Sign out").wait_for()
    anon.goto("/booking/GRH-0001"); anon.get_by_text("Booking not found").wait_for()
    check(fetch(anon, "/api/booking/cancel", {"code": "GRH-0001"})["status"] == 404)
    anon_ctx.close()

@step("14 Admin sees the booking")
def _():
    admin.goto("/admin/bookings"); admin.get_by_text("GRH-0001").first.wait_for(); shot(admin, "admin-bookings")
    admin.goto("/admin"); shot(admin, "admin-dashboard")
    state["admin_url"] = f"/admin/bookings/{sql('select id from bookings where code=$$GRH-0001$$')}"

def set_status(label):
    admin.goto(state["admin_url"]); admin.get_by_label("New status").select_option(label=label); admin.get_by_role("button", name="Update status").click()
    admin.wait_for_url(re.compile(r"(saved|error)=")); check("saved=1" in admin.url, admin.url)

@step("15 Assign a technician to every visit")
def _():
    for trade, name in [("electrical", "Test Electrician"), ("ac", "Test AC Tech"), ("plumbing", "Test Plumber")]:
        admin.goto(state["admin_url"]); sel = admin.get_by_label(f"Technician for {trade}")
        sel.select_option(label=name); sel.locator("xpath=..").get_by_role("button", name="Assign").click(); admin.wait_for_url(re.compile(r"(saved|error)=")); check("saved=1" in admin.url, admin.url)
    check(admin.get_by_test_id("status").inner_text() == "Technician assigned")
    set_status("Technician on the way"); set_status("Technician arrived")

@step("16 Technician submits a quotation; office must approve before the customer sees it")
def _():
    token = sql("select token from technicians where name='Test Plumber'")
    tc, tp = new_ctx(390, 844); tp.goto(f"/tech/{token}"); form = tp.locator("form").first
    form.locator("[name=desc0]").fill("Angle valve"); form.locator("[name=unit0]").fill("350"); form.locator("[name=kind0]").select_option("material")
    form.get_by_role("button", name="Submit to office").click(); tp.get_by_text("Submitted to the office").wait_for(); shot(tp, "technician-mobile"); tc.close()
    check(sql("select status from quotes") == "draft")
    page.goto("/booking/GRH-0001"); page.get_by_test_id("status").wait_for(); check(page.get_by_test_id("quote").count() == 0, "customer sees draft")
    admin.goto(state["admin_url"]); admin.get_by_role("button", name="Approve and send to customer").click(); admin.wait_for_url(re.compile(r"saved=1"))
    check(admin.get_by_test_id("status").inner_text() == "Customer approval pending")

@step("17a Customer approves the quotation")
def _():
    before = int(sql("select final_amount from bookings where code='GRH-0001'"))
    page.goto("/booking/GRH-0001"); page.get_by_test_id("quote").wait_for(); shot(page, "quotation-desktop")
    page.get_by_role("button", name="Approve quotation").click(); page.get_by_role("button", name="Approve quotation").wait_for(state="detached")
    check(int(sql("select final_amount from bookings where code='GRH-0001'")) == before + 35000)

@step("17b Customer rejects a second quotation; amount unchanged")
def _():
    before = sql("select final_amount from bookings where code='GRH-0001'")
    admin.goto(state["admin_url"]); admin.get_by_label("Description 1").fill("Extra regulator"); admin.get_by_label("Unit price 1").fill("200")
    admin.get_by_role("button", name="Save draft").click(); admin.wait_for_url(re.compile(r"saved=1"))
    admin.goto(state["admin_url"]); admin.get_by_role("button", name="Approve and send to customer").click(); admin.wait_for_url(re.compile(r"saved=1"))
    page.goto("/booking/GRH-0001"); page.get_by_role("button", name="Reject").click(); page.get_by_role("button", name="Reject").wait_for(state="detached")
    check(sql("select final_amount from bookings where code='GRH-0001'") == before)
    check(sql("select string_agg(status, ',' order by id) from quotes") == "approved,rejected")

@step("18 Final amount due is updated and paid online")
def _():
    page.goto("/booking/GRH-0001"); check(page.get_by_test_id("due").inner_text() == "₹350", page.get_by_test_id("due").inner_text())
    page.get_by_role("button", name=re.compile("^Pay Now")).click(); page.wait_for_function("document.querySelector('[data-testid=due]')?.textContent === '₹0'")
    check(sql("select count(*) from payments where status='paid'") == "2")

@step("19 Customer sees status through completion and can leave feedback")
def _():
    set_status("Work in progress") if sql("select status from bookings where code='GRH-0001'") != "in_progress" else None
    set_status("Work completed"); set_status("Payment completed")
    page.goto("/booking/GRH-0001"); check(page.get_by_test_id("status").inner_text() == "Payment completed", page.get_by_test_id("status").inner_text())
    page.get_by_role("button", name="Submit feedback").click(); page.get_by_text("Thank you for your 5-star feedback.").wait_for()
    page.goto("/account"); page.get_by_text("GRH-0001").first.wait_for(); shot(page, "account-desktop")
    page.goto("/booking/GRH-0001/invoice"); page.get_by_text("GRH-0001").first.wait_for(); shot(page, "invoice-desktop")

@step("20 Admin downloads reports")
def _():
    for rep in ["bookings", "payments", "payouts", "services"]:
        r = admin_ctx.request.get(f"/admin/export/{rep}"); check(r.status == 200 and "csv" in r.headers["content-type"], f"{rep} {r.status}")
        if rep == "bookings": check("GRH-0001" in r.text())
    admin.goto("/admin/finance"); shot(admin, "admin-finance")

@step("Cancel a paid booking: refund is requested, then processed once by the owner")
def _():
    page.goto("/services/plumbing/washbasin-installation"); page.locator("#enquire").get_by_role("button", name="Book Now").click(); page.wait_for_url("**/cart")
    page.goto("/checkout"); page.get_by_text("Verified: +91").wait_for()
    field(page, "Area").select_option(label="Royal Nagar")
    f = page.get_by_test_id("visit-plumbing"); f.get_by_label("Preferred date").fill(state["day"]); f.get_by_role("button", name="14:00 - 16:00").click()
    page.get_by_label(re.compile("Pay now online")).check(); page.get_by_role("checkbox").check(); page.get_by_role("button", name="Pay Now").click(); page.wait_for_url(re.compile("GRH-0002"), timeout=15000)
    page.wait_for_function("document.querySelector('[data-testid=due]')?.textContent === '₹0'")
    page.get_by_role("button", name="Cancel booking").click(); page.get_by_role("button", name="Yes, cancel").click(); page.get_by_text(re.compile("Refund ₹599: requested")).wait_for()
    admin.goto("/admin/finance"); admin.get_by_role("button", name="Process").first.click(); admin.wait_for_url(re.compile(r"(saved|error)="))
    check(sql("select status from refunds") == "processed", sql("select status from refunds"))

@step("Admin CRUD: add, price-edit and disable a service without code changes")
def _():
    admin_add("services", {"Name": "Test Door Camera", "Category": "Electrical", "Price type": "fixed", "Price ₹": "450", "Availability": "available", "URL slug": "test-door-camera", "Order": "99", "Maximum quantity": "3"}, checks=[("Enabled", True)])
    page.goto("/services/electrical/test-door-camera"); check("450" in page.get_by_test_id("price").inner_text())
    sid = sql("select id from services where slug='test-door-camera'")
    admin.goto(f"/admin/m/services?edit={sid}"); f = admin.locator("form.card").first; field(f, "Price ₹").fill("475"); f.get_by_role("button", name="Save").click(); admin.wait_for_url(re.compile("saved=1"))
    page.reload(); check("475" in page.get_by_test_id("price").inner_text(), "price edit not shown")
    admin.goto(f"/admin/m/services?edit={sid}"); f = admin.locator("form.card").first; field(f, "Enabled").uncheck(); f.get_by_role("button", name="Save").click(); admin.wait_for_url(re.compile("saved=1"))
    r = fetch(page, "/api/price", {"items": [{"serviceId": int(sid), "qty": 1, "options": [], "addons": []}]}); check(r["body"]["total"] == 0 and r["body"]["problems"], "disabled service still priced")
    check(sql("select count(*) from audit_logs where action='update services'") == "2")

@step("Non-operational services cannot be booked")
def _():
    sid = int(sql("select s.id from services s where status='coming_soon' limit 1"))
    r = fetch(page, "/api/price", {"items": [{"serviceId": sid, "qty": 1, "options": [], "addons": []}]}); check(r["body"]["problems"])

@step("Roles: operations user cannot open finance or settings")
def _():
    admin_add("admins", {"Email": "ops@test.local", "Name": "Ops", "Role": "operations", "New password (10+ characters)": "ops-password-123"})
    c, p = new_ctx(); admin_login(p, "ops@test.local", "ops-password-123")
    for path in ["/admin/finance", "/admin/settings", "/admin/m/admins", "/admin/audit"]:
        p.goto(path); p.wait_for_url(re.compile(r"denied=1"), timeout=8000)
    check(c.request.get("/admin/export/payments", max_redirects=0).status != 200, "ops downloaded payments"); c.close()

@step("Enquiry form and admin enquiry list")
def _():
    page.goto("/contact"); page.get_by_label("Your name").fill("Enquiry Person"); page.get_by_label("Mobile number").fill("9876543210"); page.get_by_label("Message").fill("Need a quote"); page.get_by_role("button", name="Send enquiry").click()
    page.get_by_text("Thank you").wait_for(); admin.goto("/admin/enquiries"); admin.get_by_text("Enquiry Person").wait_for()

@step("Photo upload: images accepted, other files refused, customer photos are private")
def _():
    png = open(os.path.join(HERE, "..", "public", "brand", "mark.png"), "rb").read()
    r = admin_ctx.request.post("/api/upload", multipart={"file": {"name": "a.png", "mimeType": "image/png", "buffer": png}}); check(r.status == 200, f"upload {r.status}")
    name = r.json()["name"]; check(name.startswith("private-"))
    r = admin_ctx.request.post("/api/upload", multipart={"file": {"name": "a.png", "mimeType": "image/png", "buffer": b"<svg onload=alert(1)>"}}); check(r.status == 400, f"non-image {r.status}")
    anon = browser.new_context(base_url=B); check(anon.request.get(f"/api/files/{name}").status == 404, "private photo public"); anon.close()
    check(admin_ctx.request.get(f"/api/files/{name}").status == 200)

@step("Admin: settings show contact buttons; service photo upload appears on the site")
def _():
    admin.goto("/admin/settings"); admin.locator("[name='contact.phone']").fill("9000000000"); admin.locator("[name='contact.whatsapp']").fill("919000000000")
    admin.get_by_role("button", name=re.compile("Save")).click(); admin.wait_for_url(re.compile(r"(saved|error)=")); check("saved=1" in admin.url, admin.url)
    page.goto("/"); check(page.get_by_role("link", name="WhatsApp support").is_visible()); check(page.get_by_role("link", name="Call Us: 9000000000").count() == 1)
    sid = sql("select id from services where slug='tap-replacement'")
    admin.goto(f"/admin/m/services?edit={sid}"); f = admin.locator("form.card").first; f.locator("input[type=file]").set_input_files(os.path.join(HERE, "..", "public", "brand", "hero.jpg"))
    f.get_by_role("button", name="Save").click(); admin.wait_for_url(re.compile(r"(saved|error)=")); check("saved=1" in admin.url, admin.url)
    page.goto("/services/plumbing/tap-replacement"); img = page.get_by_role("img", name="Tap replacement").first; img.wait_for()
    check(page.request.get(img.get_attribute("src")).status == 200)

@step("Layouts: no horizontal overflow on mobile, tablet and desktop")
def _():
    bad = []
    sizes = {"mobile": (390, 844), "tablet": (820, 1180), "desktop": (1440, 900)}
    for label, (w, h) in sizes.items():
        c, p = new_ctx(w, h)
        for path in ["/", "/services", "/services/electrical", "/services/ac-services/ac-general-servicing", "/cart", "/checkout", "/account", "/contact", "/faq", "/how-it-works", "/partner", "/policies/refunds"]:
            if path == "/cart":
                p.goto("/services/electrical/fan-installation"); p.locator("#enquire").get_by_role("button", name="Add to Cart").click(); p.wait_for_timeout(200)
            r = p.goto(path); p.wait_for_load_state("networkidle")
            if r.status != 200: bad.append(f"{label} {path} status {r.status}")
            over = p.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            if over > 1: bad.append(f"{label} {path} +{over}px")
            key = {"/": "home", "/services": "services", "/cart": "cart", "/checkout": "checkout", "/services/ac-services/ac-general-servicing": "detail"}.get(path)
            if key: shot(p, f"{key}-{label}", full=label != "desktop")
        c.close()
    c, p = new_ctx(390, 844); admin_login(p)
    for path in ["/admin", "/admin/bookings", state.get("admin_url", "/admin/bookings"), "/admin/m/services", "/admin/finance", "/admin/settings"]:
        p.goto(path); over = p.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        if over > 1: bad.append(f"mobile {path} +{over}px")
    c.close(); check(not bad, "; ".join(bad))

@step("Missing pages return 404; admin export refuses anonymous users")
def _():
    for path in ["/services/nope", "/services/electrical/nope", "/policies/nope", "/nope-page"]:
        r = admin_ctx.request.get(path); check(r.status == 404, f"{path} -> {r.status}")

@step("No uncaught browser errors")
def _():
    print("\n".join(errors)); check(not errors, "; ".join(errors[:5]))

browser.close(); pw.stop()
json.dump(results, open(os.path.join(HERE, "results.json"), "w"), indent=1)
failed = sum(1 for r in results if r[1] == "FAIL")
print(f"\n{len(results) - failed} passed, {failed} failed")
sys.exit(1 if failed else 0)
