// Seeds the launch catalogue. Safe to re-run: it never overwrites rows that already exist.
import crypto from "node:crypto";
import pg from "pg";

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const q = (s, p) => db.query(s, p);
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// [name, price in rupees, F|S|I, minutes, subcategory, flags(P popular, K featured)]
const catalogue = [
  ["Electrical", "electrical", "available", "Safe switch, fan, light and wiring work.", [
    ["Electrician visit and inspection",149,"I",45,"Inspection","P"],["Switch and socket replacement",99,"F",20,"Switches"],
    ["Fan installation",249,"F",45,"Fans","P"],["Fan repair",149,"I",45,"Fans"],["Fan regulator replacement",99,"F",20,"Fans"],
    ["Light and LED installation",99,"F",20,"Lighting"],["Chandelier installation",599,"S",90,"Lighting"],
    ["Switchboard repair",199,"S",45,"Switches"],["MCB and fuse repair",199,"S",30,"Protection"],
    ["Wiring and electrical fault diagnosis",149,"I",60,"Inspection"],["Inverter installation",999,"S",90,"Power"],
    ["Inverter repair",149,"I",60,"Power"],["Geyser electrical installation",399,"S",45,"Appliance points"],
    ["Doorbell installation",149,"F",30,"Fittings"],["TV mounting and electrical connections",399,"S",60,"Fittings"]]],
  ["AC Services", "ac", "available", "Servicing, deep cleaning, installation and diagnosis.", [
    ["AC inspection",199,"I",45,"Inspection"],["AC general servicing",599,"F",45,"Servicing","PK"],
    ["AC deep cleaning",1299,"F",75,"Servicing","P"],["AC foam jet cleaning",899,"F",60,"Servicing"],
    ["AC chemical wash",2499,"S",150,"Servicing"],["AC installation",1699,"S",120,"Installation"],
    ["AC uninstallation",799,"F",60,"Installation"],["AC uninstallation and installation",2299,"S",180,"Installation"],
    ["AC water leakage inspection",199,"I",45,"Inspection"],["AC cooling issue diagnosis",199,"I",45,"Inspection"],
    ["AC gas leakage inspection",199,"I",45,"Inspection"],["AC refrigerant refill (after diagnosis)",199,"I",60,"Inspection"]]],
  ["Plumbing", "plumbing", "available", "Taps, drains, leaks, fittings and water motors.", [
    ["Plumber visit and inspection",149,"I",45,"Inspection","P"],["Tap and mixer repair",249,"S",30,"Taps","P"],
    ["Tap replacement",199,"F",30,"Taps"],["Washbasin installation",599,"S",60,"Bathroom"],
    ["Toilet flush repair",349,"S",45,"Bathroom"],["Shower installation",249,"F",30,"Bathroom"],
    ["Water leakage repair",149,"I",45,"Leaks and pipes"],["Pipe replacement",149,"I",60,"Leaks and pipes"],
    ["Drain blockage removal",349,"S",45,"Drains","P"],["Bathroom fittings installation",199,"S",45,"Bathroom"],
    ["Water motor installation and repair",149,"I",60,"Motors"]]],
  ["Washing Machine", "appliance", "enquiry", "Inspection, installation and repairs.", [
    ["Washing machine inspection",199,"I",45],["Washing machine installation and uninstallation",399,"S",45],["Washing machine drainage issues",199,"I",45],
    ["Washing machine water inlet issues",199,"I",45],["Washing machine spin and vibration problems",199,"I",45],["Washing machine general repairs",199,"I",60],["Washing machine preventive maintenance",499,"S",60]]],
  ["Refrigerator", "appliance", "enquiry", "Cooling, leaks, noise and door problems.", [
    ["Refrigerator inspection",199,"I",45],["Refrigerator cooling issue diagnosis",199,"I",45],["Refrigerator water leakage",199,"I",45],
    ["Refrigerator noise issues",199,"I",45],["Refrigerator door and gasket problems",199,"I",45],["Refrigerator general repairs",199,"I",60]]],
  ["Other Appliances", "appliance", "enquiry", "Microwave, geyser, purifier and more.", [
    ["Microwave repair",199,"I",45],["Dishwasher repair",199,"I",60],["Geyser repair",199,"I",45],["Water purifier service",199,"I",45],["Mixer grinder repair",199,"I",45],["Other appliance repair",199,"I",45]]],
  ["Home Cleaning", "cleaning", "coming_soon", "Deep cleaning for homes and furnishings.", [
    ["1 BHK full deep cleaning",2799,"S",240],["2 BHK full deep cleaning",3799,"S",300,"","K"],["3 BHK full deep cleaning",5499,"S",360],["4 BHK full deep cleaning",6999,"S",420],
    ["Kitchen deep cleaning",1299,"S",150],["Bathroom deep cleaning",549,"F",60],["Sofa cleaning",299,"S",60],["Mattress cleaning",499,"S",45],["Carpet cleaning",549,"S",45],["Move-in or move-out cleaning",2999,"S",300]]],
  ["Pest Control", "pest", "enquiry", "Treatments quoted to your home.", [
    ["Cockroach control",1199,"S",60],["Ant control",1199,"S",60],["General pest control",1199,"S",60],["Termite inspection and treatment",199,"I",60],["Bed bug treatment",199,"I",60],["Mosquito control",1199,"S",60]]],
  ["Carpentry", "carpentry", "enquiry", "Assembly, doors, locks and minor woodwork.",
    ["Furniture assembly","Door repair","Lock installation","Cabinet repair","Curtain rod installation","Shelf installation","Minor woodwork"].map((n) => [n,149,"I",60])],
  ["Painting and Maintenance", "painting", "enquiry", "Painting, waterproofing checks and handyman help.",
    ["Wall painting","Touch-up painting","Waterproofing inspection","Minor wall repairs","General handyman services","Home maintenance packages"].map((n) => [n,149,"I",60])],
  ["Water Tank", "tank", "coming_soon", "Overhead and underground tank care.", [
    ["Overhead tank cleaning",999,"S",90],["Underground tank cleaning",1699,"S",150],["Tank inspection",149,"I",30],["Tank disinfection",399,"F",45]]],
  ["Car Cleaning", "car", "unavailable", "Exterior and interior car care.", [
    ["Exterior car wash",449,"F",45],["Interior car cleaning",699,"S",60],["Full car cleaning",999,"S",90]]],
];

const types = { F: "fixed", S: "starting", I: "inspection" };
let sort = 0;
for (const [name, trade, status, description, services] of catalogue) {
  const slug = slugify(name);
  await q("insert into categories (slug,name,description,trade,sort) values ($1,$2,$3,$4,$5) on conflict (slug) do nothing", [slug, name, description, trade, ++sort]);
  const cat = (await q("select id from categories where slug=$1", [slug])).rows[0].id;
  let n = 0;
  for (const [sname, price, t, minutes, sub = "", flags = ""] of services) {
    const inspection = t === "I";
    const short = inspection ? "A technician checks the problem and sends an itemised quote for your approval." : t === "S" ? "Starting price for a standard job. Extra scope is quoted before work starts." : "Fixed labour price for a clearly defined job.";
    const included = inspection ? "Visit to your address\nDiagnosis of the reported problem\nItemised quotation before any repair" : "Labour for the service named\nBasic test after completion\nClearing of work debris";
    const excluded = inspection ? "Repair labour (quoted separately)\nSpare parts and materials" : "Spare parts and materials unless listed\nCivil, masonry or painting work\nAny work you have not approved";
    const conditions = inspection ? "The visit fee is adjusted against repair work you approve." : t === "S" ? "The final amount can change with size, height, access or parts. You approve any change first." : "Applies to a standard job where existing connections and fittings are in working order.";
    await q(`insert into services (category_id,slug,name,subcategory,short,description,included,excluded,conditions,price_type,price,duration_min,status,popular,featured,sort,max_qty,needs_issue)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) on conflict (slug) do nothing`,
      [cat, slugify(sname), sname, sub, short, `${sname} at your home in Tirupati. ${short}`, included, excluded, conditions, types[t], price * 100, minutes, status, flags.includes("P"), flags.includes("K"), ++n, inspection ? 1 : 10, inspection || trade === "electrical" || trade === "plumbing"]);
  }
}

// Options and add-ons (added once)
if (!(await q("select 1 from service_options limit 1")).rowCount) {
  const ac = (await q("select s.id from services s join categories c on c.id=s.category_id where c.trade='ac' and price_type<>'inspection'")).rows;
  for (const { id } of ac)
    for (const [g, l, d, o] of [["AC type","Split AC",0,1],["AC type","Window AC",0,2],["Capacity","Up to 1.5 ton",0,1],["Capacity","2 ton and above",100,2]])
      await q("insert into service_options (service_id,grp,label,price_delta,sort) values ($1,$2,$3,$4,$5)", [id, g, l, d * 100, o]);
  const bhk = (await q("select id from services where slug like '%bhk-full-deep-cleaning'")).rows;
  for (const { id } of bhk)
    for (const [name, price] of [["Sofa cleaning (5 seats)",899],["Fridge interior",299],["Balcony",249]])
      await q("insert into addons (service_id,name,price) values ($1,$2,$3)", [id, name, price * 100]);
}

if (!(await q("select 1 from areas limit 1")).rowCount)
  for (const [n, p] of [["Korramenugunta / Renigunta Road","517501,517506"],["Mangalam / Karakambadi Road","517507"],["Royal Nagar","517501"],["Daminedu / SV Auto Nagar","517503,517506"],["Thummalagunta / Alipiri side","517505,517502,517507"],["Padipeta","517505,517503"]])
    await q("insert into areas (name,pincodes) values ($1,$2)", [n, p]);

if (!(await q("select 1 from faqs limit 1")).rowCount)
  for (const [i, [a, b]] of [
    ["Which areas do you serve?","We currently serve selected areas of Tirupati. Use the area checker or choose your area at checkout."],
    ["How is the price decided?","Fixed services show the labour price. Starting services show the minimum for a standard job. Inspection services charge a visit fee and are then quoted."],
    ["Can extra work start without my approval?","No. You receive an itemised quotation and approve or reject it before any additional work."],
    ["Can I book several services together?","Yes. Add them to one cart. We group work by trade and show how many visits it needs."],
    ["How do I cancel?","Cancelling is free until the technician is on the way. After that the visit fee applies."]].entries())
    await q("insert into faqs (question,answer,sort) values ($1,$2,$3)", [a, b, i]);

const draft = "Draft for legal review before launch.\n\n";
const pages = [
  ["cancellation-and-rescheduling","Cancellation and Rescheduling","You may cancel or reschedule from your booking page.\n\nCancelling is free until the technician is on the way. After dispatch, the visit fee for your booking is retained and any other amount paid is refunded.\n\nRescheduling is available until the technician is on the way, subject to slot availability."],
  ["refunds","Refund Policy","Refunds are made to the original payment method after review by our team. Bank processing time is additional.\n\nPayments made in cash are refunded by a method agreed with you."],
  ["privacy","Privacy Policy","We collect your name, phone number, email if given, service address and any photos you upload, only to arrange and deliver your service.\n\nPayment details are handled by the payment gateway and are not stored by us. Contact us to ask for a copy or deletion of your data, subject to records we must keep by law."],
  ["terms","Terms and Conditions","GrihaGo arranges home services in selected areas. Prices shown are for the scope described on each service page. Additional work and parts are quoted and need your approval.\n\nPlease ensure an adult is present and the work area is safe and accessible."],
  ["warranty","Service Warranty","No blanket warranty is offered at present. Where a warranty applies to a specific job or part, it is stated in your quotation or invoice."]];
for (const [s, t, b] of pages) await q("insert into pages (slug,title,body) values ($1,$2,$3) on conflict (slug) do nothing", [s, t, draft + b]);

const settings = {
  content: { heroTitle: "Complete Home Care, Made Simple.", heroText: "Electrical, AC, plumbing and home maintenance in Tirupati. Clear prices, one cart for every job, and no extra work without your approval.", banner: "", heroImage: "/brand/hero.jpg", metaTitle: "GrihaGo | Home services in Tirupati", metaDescription: "Book electrical, AC and plumbing services in Tirupati. Transparent prices and approval before extra work." },
  contact: { phone: "", whatsapp: "", email: "" },
  rules: { acceptingBookings: true, payAfterService: true, onlinePayment: true, minVisit: 24900, gstPercent: 0, slots: ["09:00 - 11:00", "11:00 - 13:00", "14:00 - 16:00", "16:00 - 18:00"], slotCapacity: 3, daysAhead: 14, leadHours: 3, closedDates: [], opsPartnerPercent: 0, holdMinutes: 30 },
};
for (const [k, v] of Object.entries(settings)) await q("insert into settings values ($1,$2) on conflict (key) do nothing", [k, JSON.stringify(v)]);

const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (ADMIN_EMAIL && ADMIN_PASSWORD) {
  if (ADMIN_PASSWORD.length < 10) throw new Error("ADMIN_PASSWORD must be at least 10 characters");
  const salt = crypto.randomBytes(16);
  const hash = `${salt.toString("hex")}:${crypto.scryptSync(ADMIN_PASSWORD, salt, 32).toString("hex")}`;
  await q("insert into admins (email,name,role,password_hash) values ($1,'Owner','owner',$2) on conflict (email) do nothing", [ADMIN_EMAIL.toLowerCase(), hash]);
}
console.log("seed complete");
await db.end();
