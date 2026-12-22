import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import type { LinkForm } from "../actions";
import WebsiteForm from "./WebsiteForm";

export const metadata: Metadata = { robots: { index: false } };

const hex = (v?: string) => (v && /^[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v) ? `#${v}` : null);

// The enquiry form a business puts on its own website, in a frame (public/embed.js sizes it).
// No Oatcake chrome, a see-through background so it sits on their page, and their own colour.
// ?accent=1f3a5f sets the button colour, ?theme=dark suits a dark website, ?intro=0 drops the heading.
export default async function WebsiteFormPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ accent?: string; theme?: string; intro?: string }> }) {
  const { slug } = await params;
  const { accent, theme, intro } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.rpc("request_form", { slug });
  const form = data as LinkForm | null;
  const colour = hex(accent);
  const dark = theme === "dark";

  return (
    <div className={`web-form${dark ? " web-form-dark" : ""}`} style={colour ? ({ "--accent": colour, "--accent-ink": "#fff" } as React.CSSProperties) : undefined}>
      <style>{"html,body{background:transparent!important}body{padding:0!important}"}</style>
      {!form ? (
        <div className="group"><div className="row stack"><b>Not taking enquiries online right now</b><span className="when">Please get in touch directly instead.</span></div></div>
      ) : (
        <>
          {intro !== "0" && (
            <>
              <h2 className="web-form-title">Tell us about your job</h2>
              <p className="sub">
                Thanks for your interest in working with {form.name}! Fill in as much as you can below and we&apos;ll reply with a rough quote or a few questions.
              </p>
            </>
          )}
          <WebsiteForm slug={slug} form={form} />
        </>
      )}
    </div>
  );
}
