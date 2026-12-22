"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import FilesInput from "@/components/FilesInput";
import { todayISO } from "@/lib/priority";
import { createClient } from "@/lib/supabase/client";
import { uploadPreview } from "@/lib/preview";
import { sendWebsiteRequest, type LinkForm } from "../actions";

const MAX_FILE_MB = 10;
const MAX_FILES = 5;

// Tells the page around the frame how tall the form is, so it never scrolls inside the frame.
function useFrameHeight(ref: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    if (window.parent === window || !ref.current) return;
    const send = () => window.parent.postMessage({ oatcake: "height", height: Math.ceil(document.documentElement.scrollHeight) }, "*");
    const watch = new ResizeObserver(send);
    watch.observe(ref.current);
    send();
    return () => watch.disconnect();
  }, [ref]);
}

export default function WebsiteForm({ slug, form }: { slug: string; form: LinkForm }) {
  const box = useRef<HTMLDivElement>(null);
  useFrameHeight(box);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // "Not sure" files the job under Other where there is one.
  const notSure = form.types.find((t) => /^other$/i.test(t.name))?.name ?? "";

  useEffect(() => {
    if (sent && window.parent !== window) window.parent.postMessage({ oatcake: "sent" }, "*");
  }, [sent]);

  if (sent)
    return (
      <div ref={box} className="group">
        <div className="row stack">
          <b>Thank you, that&apos;s sent.</b>
          <span className="when">{form.name} has your enquiry and will be in touch. We&apos;ve emailed you a link where you can follow it and reply.</span>
          {note && <span className="error">{note}</span>}
        </div>
      </div>
    );

  return (
    <div ref={box}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const files = (data.getAll("files") as File[]).filter((x) => x.size > 0);
          data.delete("files");
          const tooBig = files.find((x) => x.size > MAX_FILE_MB * 1024 * 1024);
          if (tooBig) return setError(`${tooBig.name} is over ${MAX_FILE_MB} MB. Send a smaller one, or email it after.`);
          if (files.length > MAX_FILES) return setError(`Add up to ${MAX_FILES} photos.`);
          start(async () => {
            setError(null);
            const res = await sendWebsiteRequest(slug, data);
            if (res.error || !res.ticketId) return setError(res.error ?? "That didn't send. Try again.");
            const failed: string[] = [];
            if (files.length) {
              const supabase = createClient();
              const { data: folder } = await supabase.rpc("link_upload_folder", { p_ticket: res.ticketId });
              for (const file of files) {
                const path = `${folder}/${Date.now()}-${file.name.replace(/[^\w.\-]+/g, "_")}`;
                const up = folder ? await supabase.storage.from("inspiration").upload(path, file) : { error: new Error("no folder") };
                if (!up.error) await uploadPreview(supabase, "inspiration", path, file);
                const att = up.error ? up : await supabase.rpc("attach_link_file", { p_ticket: res.ticketId, p_path: path, p_name: file.name });
                if (att.error) failed.push(file.name);
              }
            }
            if (failed.length) setNote(`Your enquiry was sent, but these photos didn't upload: ${failed.join(", ")}. You can reply with them from the link in your email.`);
            setSent(true);
          });
        }}
      >
        <div className="group">
          <div className="row stack"><label htmlFor="wf-name">Your name or company name *</label><input id="wf-name" name="name" required autoComplete="name" maxLength={80} /></div>
          <div className="row stack"><label htmlFor="wf-email">Email *</label><input id="wf-email" name="email" type="email" required autoComplete="email" /></div>
          <div className="row stack"><label htmlFor="wf-phone">Phone</label><input id="wf-phone" name="phone" type="tel" autoComplete="tel" maxLength={40} /></div>
          <div className="row stack"><label htmlFor="wf-address">Address</label><textarea id="wf-address" name="address" rows={2} autoComplete="street-address" maxLength={500} style={{ minHeight: 0 }} /></div>
        </div>

        <div className="group">
          {form.types.length > 1 && (
            <div className="row stack">
              <label htmlFor="wf-type">What kind of job is it?</label>
              <select id="wf-type" name="type" defaultValue={notSure}>
                <option value={notSure}>Not sure</option>
                {form.types.filter((t) => t.name !== notSure).map((t) => <option key={t.id}>{t.name}</option>)}
              </select>
            </div>
          )}
          <div className="row stack">
            <label htmlFor="wf-summary">Please give us a brief summary of what you&apos;re looking for *</label>
            <span className="hint">An exterior fascia painted, a house sign, an A-board, a mural? Would you like any of it in gold leaf?</span>
            <textarea id="wf-summary" name="summary" required maxLength={4000} />
          </div>
          <div className="row stack">
            <label htmlFor="wf-files">Photos of your shopfront, window, wall or the area to be painted</label>
            <span className="hint">Up to {MAX_FILES} photos, {MAX_FILE_MB} MB each.</span>
            <FilesInput id="wf-files" accept="image/*,application/pdf" />
          </div>
          <div className="row stack">
            <label htmlFor="wf-wording">What is the wording going on the sign? *</label>
            <span className="hint">If it&apos;s a lot of text (like menu boards), we can sort it by email. Just tell us roughly how many items there are.</span>
            <textarea id="wf-wording" name="wording" required maxLength={4000} />
          </div>
          <div className="row stack">
            <label htmlFor="wf-measurements">Measurements *</label>
            <span className="hint">Rough measurements are fine if you don&apos;t have exact ones yet. Size changes the cost quite a bit, and we work at all scales.</span>
            <input id="wf-measurements" name="measurements" required maxLength={300} placeholder="e.g. 3m × 60cm" />
          </div>
          <div className="row stack">
            <label htmlFor="wf-height">If the sign is up high, roughly how far is it from the ground?</label>
            <span className="hint">So we can see if we need to hire access equipment.</span>
            <input id="wf-height" name="height" maxLength={100} placeholder="e.g. about 4m" />
          </div>
          <div className="row stack">
            <label htmlFor="wf-deadline">Do you have a deadline or opening date? *</label>
            <span className="hint">Even a rough date gives us an idea of the time frame.</span>
            <input id="wf-deadline" name="deadline" type="date" required min={todayISO()} />
          </div>
          <fieldset className="row stack web-form-choice">
            <legend>Do you need us to design something for you? *</legend>
            <div>
              {["Yes", "No", "Maybe"].map((v) => (
                <label key={v}><input type="radio" name="design" value={v} required /> {v}</label>
              ))}
            </div>
          </fieldset>
        </div>

        {error && <p className="error">{error}</p>}
        <button className="btn wide" disabled={pending}>{pending ? "Sending…" : "Send enquiry"}</button>
        <p className="foot web-form-foot">Sent with Oatcake</p>
      </form>
    </div>
  );
}
