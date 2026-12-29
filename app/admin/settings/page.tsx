import { requireAdmin } from "@/lib/admin";
import { getSettings } from "@/lib/core";
import { saveSettings } from "../actions";
import { Shell } from "../ui";

export default async function Settings({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const me = await requireAdmin("settings");
  const { content, contact, rules } = await getSettings();
  const Text = ({ name, label, value }: { name: string; label: string; value: string | number }) => <label><span>{label}</span><input name={name} defaultValue={value} /></label>;
  const labels: Record<string, string> = { heroTitle: "Homepage headline", heroText: "Homepage supporting text", banner: "Promotional banner (blank = hidden)", heroImage: "Hero image path", metaTitle: "SEO title", metaDescription: "SEO description" };
  return (
    <Shell admin={me} title="Settings" sp={await searchParams}>
      <form action={saveSettings} className="space-y-4">
        <fieldset className="card grid gap-3 md:grid-cols-2"><legend className="sr-only">Content</legend><h3 className="md:col-span-2">Homepage and SEO</h3>{Object.entries(content).map(([k, v]) => <Text key={k} name={`content.${k}`} label={labels[k] || k} value={v} />)}<label><span>Upload new hero image</span><input type="file" name="hero" accept="image/*" /></label></fieldset>
        <fieldset className="card grid gap-3 md:grid-cols-3"><h3 className="md:col-span-3">Contact details</h3><Text name="contact.phone" label="Phone" value={contact.phone} /><Text name="contact.whatsapp" label="WhatsApp (with 91)" value={contact.whatsapp} /><Text name="contact.email" label="Email" value={contact.email} /></fieldset>
        <fieldset className="card grid gap-3 md:grid-cols-3"><h3 className="md:col-span-3">Booking and money rules</h3>
          {([["acceptingBookings", "Accept online bookings"], ["payAfterService", "Allow pay after service"], ["onlinePayment", "Allow online payment"]] as const).map(([k, l]) => <label key={k} className="flex items-center gap-2"><input type="checkbox" name={k} defaultChecked={rules[k]} />{l}</label>)}
          <Text name="minVisit" label="Minimum per visit ₹" value={rules.minVisit / 100} /><Text name="gstPercent" label="GST % added at checkout" value={rules.gstPercent} /><Text name="slotCapacity" label="Visits per slot per trade" value={rules.slotCapacity} />
          <Text name="daysAhead" label="Days bookable ahead" value={rules.daysAhead} /><Text name="leadHours" label="Minimum notice (hours)" value={rules.leadHours} /><Text name="holdMinutes" label="Unpaid slot hold (minutes)" value={rules.holdMinutes} />
          <Text name="opsPartnerPercent" label="Operations partner % of commission" value={rules.opsPartnerPercent} />
          <label><span>Time slots, one per line</span><textarea name="slots" rows={4} defaultValue={rules.slots.join("\n")} /></label><label><span>Closed dates (YYYY-MM-DD)</span><textarea name="closedDates" rows={4} defaultValue={rules.closedDates.join("\n")} /></label>
        </fieldset>
        <button className="btn">Save settings</button>
      </form>
    </Shell>
  );
}
