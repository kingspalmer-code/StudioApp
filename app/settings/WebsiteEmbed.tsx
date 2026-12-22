"use client";

import { useState } from "react";

// The code a business pastes into its own website to show the enquiry form there.
export default function WebsiteEmbed({ origin, slug }: { origin: string; slug: string }) {
  const [accent, setAccent] = useState("");
  const [dark, setDark] = useState(false);
  const [copied, setCopied] = useState(false);
  const colour = accent.replace(/^#/, "");
  const okColour = /^[0-9a-f]{3}([0-9a-f]{3})?$/i.test(colour);
  const code = `<script src="${origin}/embed.js" data-oatcake="${slug}"${okColour ? ` data-accent="${colour}"` : ""}${dark ? ` data-theme="dark"` : ""} async></script>`;
  const preview = `${origin}/r/${slug}/embed?${new URLSearchParams({ ...(okColour ? { accent: colour } : {}), ...(dark ? { theme: "dark" } : {}) })}`;
  return (
    <>
      <div className="group">
        <div className="row">
          <label htmlFor="embed-accent">Button colour</label>
          <div className="ctl"><input id="embed-accent" value={accent} onChange={(e) => setAccent(e.target.value)} placeholder="Hex from your website, e.g. #1f3a5f" maxLength={7} /></div>
          {okColour && <span aria-hidden style={{ width: 22, height: 22, borderRadius: 6, background: `#${colour}`, flex: "none" }} />}
        </div>
        <label className="row check-row" htmlFor="embed-dark">
          <span>My website is dark</span>
          <input id="embed-dark" type="checkbox" checked={dark} onChange={(e) => setDark(e.target.checked)} />
        </label>
        <div className="row stack">
          <code style={{ fontSize: 12, overflowWrap: "anywhere", whiteSpace: "pre-wrap" }}>{code}</code>
        </div>
        <div className="row">
          <button
            type="button"
            className="link"
            onClick={() => navigator.clipboard?.writeText(code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {})}
          >
            {copied ? "Copied" : "Copy code"}
          </button>
          <a href={preview} target="_blank" rel="noreferrer" style={{ marginLeft: "auto" }}>Preview the form</a>
        </div>
      </div>
      <p className="foot">
        Paste this code into your website where the form should go. On Squarespace, Wix or WordPress, add an &quot;Embed&quot;, &quot;Code&quot; or
        &quot;Custom HTML&quot; block and paste it in. Every enquiry arrives here as a new job with their photos, and they get an email to follow it.
      </p>
    </>
  );
}
