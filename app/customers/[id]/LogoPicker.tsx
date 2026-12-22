"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { flashSaved } from "@/components/Saved";
import { saveCustomerLogo } from "../../settings/actions";

// The customer's logo at the top of their profile. Tap it to add or change one; it then shows on
// their jobs, in the sidebar and on their portal.
export default function LogoPicker({ id, name, logo: start }: { id: string; name: string; logo: string }) {
  const router = useRouter();
  const [logo, setLogo] = useState(start);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function upload(file: File | undefined) {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) return setError("Use a PNG, JPG, WebP or SVG file.");
    if (file.size > 2 * 1024 * 1024) return setError("That logo is over 2MB. Try a smaller version.");
    setBusy(true);
    setError("");
    const supabase = createClient();
    const path = `${id}/${crypto.randomUUID()}.${file.type === "image/svg+xml" ? "svg" : file.type.split("/")[1]}`;
    const up = await supabase.storage.from("brand-logos").upload(path, file, { contentType: file.type });
    if (up.error) {
      setBusy(false);
      return setError(`That logo didn't upload. ${up.error.message}`);
    }
    const url = supabase.storage.from("brand-logos").getPublicUrl(path).data.publicUrl;
    const res = await saveCustomerLogo(id, url);
    setBusy(false);
    if (res.error) return setError(res.error);
    setLogo(url);
    flashSaved("Logo saved");
    router.refresh();
  }

  async function remove() {
    setBusy(true);
    const res = await saveCustomerLogo(id, "");
    setBusy(false);
    if (res.error) return setError(res.error);
    setLogo("");
    flashSaved("Logo removed");
    router.refresh();
  }

  return (
    <div className="profile-logo">
      <label className={`brand-logo-tile profile-logo-tile${busy ? " busy" : ""}`} title={logo ? "Change logo" : "Add a logo"}>
        {logo ? (
          <img src={logo} alt={`${name} logo`} />
        ) : (
          <span className="profile-logo-empty">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3.5" y="5" width="17" height="14" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="m4.5 17 5-4.5 3.5 3 2.5-2 4 3.5" />
            </svg>
            {busy ? "Uploading…" : "Add logo"}
          </span>
        )}
        <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden disabled={busy} onChange={(e) => upload(e.target.files?.[0])} />
      </label>
      {logo && (
        <button type="button" className="link when" disabled={busy} onClick={remove}>{busy ? "Saving…" : "Remove logo"}</button>
      )}
      {error && <p className="error" style={{ margin: "6px 0 0" }}>{error}</p>}
    </div>
  );
}
