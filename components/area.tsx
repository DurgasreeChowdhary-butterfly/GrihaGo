"use client";
import { useEffect, useState } from "react";
import { EnquiryForm } from "./service";

type Area = { id: number; name: string; pincodes: string };
export function AreaPicker({ areas }: { areas: Area[] }) {
  const [area, setArea] = useState("");
  const [pin, setPin] = useState("");
  useEffect(() => { try { setArea(localStorage.getItem("gg-area") || ""); } catch {} }, []);
  const matches = pin.length === 6 ? areas.filter((a) => a.pincodes.split(",").map((p) => p.trim()).includes(pin)) : [];
  return (
    <div className="mt-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <select aria-label="Service area in Tirupati" value={area} onChange={(e) => { setArea(e.target.value); try { localStorage.setItem("gg-area", e.target.value); } catch {} }}>
          <option value="">Tirupati: choose your area</option>{areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}<option value="other">My area is not listed</option>
        </select>
        <input aria-label="Check your PIN code" placeholder="Or check your PIN code" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
      </div>
      {pin.length === 6 && <p role="status" className="mt-2 text-sm text-plum">{matches.length ? `We serve parts of ${pin}: ${matches.map((a) => a.name).join(", ")}.` : "We do not serve this PIN code yet."}</p>}
      {(area === "other" || (pin.length === 6 && !matches.length)) && <div className="mt-3"><p className="mb-2 text-sm">Service is not yet available there. Leave your details and we will tell you when it is.</p><EnquiryForm type="area" message={`Please serve my area${pin ? ` (PIN ${pin})` : ""}.`} label="Notify me" /></div>}
    </div>
  );
}
