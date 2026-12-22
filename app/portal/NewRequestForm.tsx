"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import BriefHelper from "./BriefHelper";
import { alertNewRequest, tellPickedPerson } from "./actions";
import { createClient } from "@/lib/supabase/client";
import { PRIORITIES, daysFromToday, todayISO } from "@/lib/priority";
import FieldInput from "@/components/FieldInput";
import { appliesTo, groupFields, readFields, type JobField } from "@/lib/fields";
import { contactOn, coreFields, isContact, type CoreField } from "@/lib/core-fields";
import type { Business, JobType } from "@/lib/types";
import { isMyBusiness, MY_BUSINESS, SELF_PREFIX, slugify } from "@/lib/workspace";
import TellPicker, { type TellPerson } from "@/components/TellPicker";
import { uploadPreview } from "@/lib/preview";

const MAX_FILE_MB = 25;
const names = (ps: { name: string }[]) => ps.map((p) => p.name).join(", ").replace(/, ([^,]*)$/, " and $1");

export default function NewRequestForm({
  businesses,
  defaultName,
  isDesigner,
  types,
  fields: allFields,
  trade = false,
  solo = false,
  selfId,
  ownerName = "the studio",
  helper = false,
  onSent,
  followUp,
  people = [],
  core: coreProp,
}: {
  businesses: Business[];
  defaultName: string;
  isDesigner: boolean;
  types: JobType[];
  fields: JobField[];
  trade?: boolean;
  // Working alone: no customer to pick. Projects hang off the workspace's hidden business (selfId),
  // made the first time it's needed.
  solo?: boolean;
  selfId?: string;
  ownerName?: string;
  helper?: boolean;
  onSent?: (message: string) => void;
  // Starting from a finished job: the new request links back to it and starts with its details.
  followUp?: { id: number; business_id: string; title: string; type: string; brief: string };
  // For the studio: each business's clients and managers, who can be picked to hear about the job.
  people?: (TellPerson & { businesses: string[] })[];
  // The top-of-form fields as this workspace has set them up (Settings > Job form).
  core?: CoreField[];
}) {
  const router = useRouter();
  const core = coreProp ?? coreFields(null, { trade, solo });
  const formRef = useRef<HTMLFormElement>(null);
  const firstType = types[0]?.name ?? "Other";
  const [type, setType] = useState<string>(types.some((t) => t.name === followUp?.type) ? followUp!.type : firstType);
  const [deadline, setDeadline] = useState("");
  const [biz, setBiz] = useState(businesses[0]?.id ?? "");
  const [tell, setTell] = useState<string[]>([]);
  const self = useRef(selfId);
  // A job for the workspace's own business, picked as "My business" instead of a customer.
  const [mine, setMine] = useState(false);
  const customerRef = useRef<HTMLInputElement>(null);
  // A saved customer picked by name fills in their contact details; what it filled is remembered
  // so typing a different name swaps them out without wiping anything typed by hand.
  const filled = useRef<Record<string, string>>({});
  const [known, setKnown] = useState<Business | null>(null);
  // The profile columns (contact_name, invoice_address) arrive with migration 056; until then
  // businesses load without them and new customers save without a contact name.
  const profileCols = businesses.some((b) => "contact_name" in b);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  // Images pasted or dropped onto the form (from Pinterest, a screenshot, anywhere), sent with the other files.
  const [extra, setExtra] = useState<{ file: File; url: string }[]>([]);
  const hasFiles = allFields.some((f) => f.kind === "files");

  function addImages(list: File[]) {
    const images = list.filter((f) => f.type.startsWith("image/"));
    if (!images.length) return false;
    setExtra((xs) => [...xs, ...images.map((file, i) => ({ file: file.name && file.name !== "image.png" ? file : new File([file], `reference-${Date.now()}-${i}.png`, { type: file.type }), url: URL.createObjectURL(file) }))]);
    return true;
  }

  useEffect(() => {
    if (!hasFiles) return;
    const form = formRef.current;
    const paste = (e: ClipboardEvent) => {
      if (addImages(Array.from(e.clipboardData?.files ?? []))) e.preventDefault();
    };
    form?.addEventListener("paste", paste);
    return () => form?.removeEventListener("paste", paste);
  }, [hasFiles]);

  useEffect(() => {
    if (!followUp) return;
    const el = (k: string) => formRef.current?.elements.namedItem(k) as HTMLInputElement | null;
    for (const [k, v] of [["title", followUp.title], ["brief", followUp.brief], ["business_id", followUp.business_id]] as const) {
      const input = el(k);
      if (input && input.type !== "hidden") input.value = v;
    }
  }, [followUp]);

  const typeRow = types.find((t) => t.name === type);
  const lead = typeRow?.lead_days ?? 3;
  // Fields can be limited to some job types; headings with nothing under them drop out.
  // Contact person at the top saves where Requested by does, so the form asks only once.
  const fields = allFields.filter((f) => appliesTo(f, typeRow?.id) && !(f.key === "requester_name" && contactOn(core)));
  const groups = groupFields(fields);
  const job = solo ? "Project" : trade ? "Job" : "Request";
  const tight = deadline && daysFromToday(deadline) < lead;
  // The business's own clients, and any manager (managers can see every job).
  const canTell = isDesigner && !trade && !mine ? people.filter((p) => p.manager || p.businesses.includes(biz)) : [];
  const picked = canTell.filter((p) => tell.includes(p.email));

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setDone(null);
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? "").trim();
    const files = [...(f.getAll("files") as File[]).filter((x) => x.size > 0), ...extra.map((x) => x.file)];
    const tooBig = files.find((x) => x.size > MAX_FILE_MB * 1024 * 1024);
    if (tooBig) {
      setBusy(false);
      setError(`${tooBig.name} is over ${MAX_FILE_MB} MB. Share a link to it instead.`);
      return;
    }

    const supabase = createClient();
    let business_id = get("business_id");
    if (solo || (isDesigner && (mine || (trade && isMyBusiness(get("customer")))))) {
      if (!self.current) {
        const { data: created, error: selfError } = await supabase
          .from("businesses")
          .insert({ name: solo ? "My projects" : MY_BUSINESS, slug: `${SELF_PREFIX}${Math.random().toString(36).slice(2, 10)}`, color: "#8a7a70" })
          .select("id")
          .single();
        if (selfError || !created) {
          setBusy(false);
          setError(`Couldn't save that: ${selfError?.message ?? "unknown error"}.`);
          return;
        }
        self.current = created.id;
      }
      business_id = self.current!;
    } else if (trade) {
      // Customers are picked by name; a new name becomes a new customer.
      const name = get("customer");
      const existing = businesses.find((b) => b.name.trim().toLowerCase() === name.toLowerCase());
      const contact = get("contact_person").slice(0, 120);
      if (existing) {
        business_id = existing.id;
        // Details typed or changed here save onto the customer's profile; blanks never wipe what's there.
        const changes: Record<string, string> = {};
        for (const [k, col] of [["phone", "phone"], ["cust_email", "email"], ["cust_address", "address"]] as const) {
          const v = get(k);
          if (f.has(k) && v && v !== (existing[col] ?? "")) changes[col] = v;
        }
        if (profileCols && contact && !existing.contact_name) changes.contact_name = contact;
        if (Object.keys(changes).length) await supabase.from("businesses").update(changes).eq("id", existing.id);
      } else {
        const { data: created, error: custError } = await supabase
          .from("businesses")
          .insert({ name, slug: slugify(name), color: "#8a7a70", phone: get("phone"), email: get("cust_email"), address: get("cust_address"), ...(profileCols && contact ? { contact_name: contact } : {}) })
          .select("id")
          .single();
        if (custError || !created) {
          setBusy(false);
          setError(`Couldn't add that customer: ${custError?.message ?? "unknown error"}.`);
          return;
        }
        business_id = created.id;
      }
    }
    const { columns, details } = readFields(fields, get, (k) => f.get(k) != null);
    const { data: ticket, error: insertError } = await supabase
      .from("tickets")
      .insert({
        business_id,
        title: get("title"),
        type: get("type"),
        // Empty when Needed by is hidden: the workspace works without dates.
        deadline: get("deadline") || null,
        priority: get("priority") || "Standard",
        ...columns,
        ...(f.has("contact_person") ? { requester_name: get("contact_person").slice(0, 120) } : {}),
        details,
        ...(followUp ? { follows: followUp.id } : {}),
        ...(picked.length ? { tell: picked.map((p) => p.email) } : {}),
      })
      .select("id")
      .single();

    if (insertError || !ticket) {
      setBusy(false);
      setError(`${job} wasn't saved: ${insertError?.message ?? "unknown error"}. Try again.`);
      return;
    }
    // Lets the studio know on their phone. Clients only; the studio doesn't need alerting about its own jobs.
    if (!isDesigner && !trade) void alertNewRequest(ticket.id).catch(() => {});
    // The studio picked someone at the business to tell about it.
    if (isDesigner && picked.length) void tellPickedPerson(ticket.id).catch(() => {});

    const failed: string[] = [];
    for (const file of files) {
      const safe = file.name.replace(/[^\w.\-]+/g, "_");
      const path = `${business_id}/${ticket.id}/${Date.now()}-${safe}`;
      const up = await supabase.storage.from("inspiration").upload(path, file);
      if (up.error) failed.push(file.name);
      else {
        await uploadPreview(supabase, "inspiration", path, file);
        await supabase.from("ticket_files").insert({ ticket_id: ticket.id, path, name: file.name });
      }
    }

    setBusy(false);
    const message =
      failed.length
        ? `${job} saved, but these files didn't upload: ${failed.join(", ")}. Add a link to them in a note instead.`
        : trade
          ? `${job} added. It's in your list now.`
          : isDesigner
            ? `Request added to the queue.${picked.length ? ` ${names(picked)} ${picked.length > 1 ? "have" : "has"} been told.` : ""}`
            : `Request sent. ${ownerName} can see it now.`;
    if (followUp && !onSent && !failed.length) return router.push(`/tickets/${ticket.id}`);
    router.refresh();
    if (onSent && !failed.length) return onSent(message);
    formRef.current?.reset();
    setType(firstType);
    setDeadline("");
    setTell([]);
    setBiz(businesses[0]?.id ?? "");
    setMine(false);
    setKnown(null);
    filled.current = {};
    setExtra([]);
    setDone(message);
  }

  function pickCustomer(name: string) {
    const own = isMyBusiness(name);
    setMine(own);
    const b = own ? undefined : businesses.find((x) => x.name.trim().toLowerCase() === name.trim().toLowerCase());
    setKnown(b ?? null);
    const form = formRef.current;
    if (!form) return;
    const from: [string, string | undefined][] = [
      ["contact_person", b?.contact_name],
      ["phone", b?.phone],
      ["cust_email", b?.email],
      ["cust_address", b?.address],
    ];
    for (const [k, v] of from) {
      const el = form.elements.namedItem(k) as HTMLInputElement | null;
      if (!el) continue;
      if (el.value.trim() === "" || el.value === filled.current[k]) {
        el.value = v ?? "";
        filled.current[k] = el.value;
      }
    }
  }

  const readIdea = () => {
    const form = formRef.current;
    const val = (k: string) => ((form?.elements.namedItem(k) as HTMLInputElement | null)?.value ?? "").trim();
    return [val("title"), val("brief")].filter(Boolean).join(". ");
  };
  const briefField = fields.some((f) => f.key === "brief");
  const applyBrief = (text: string) => {
    const el = formRef.current?.elements.namedItem("brief") as HTMLTextAreaElement | null;
    if (!el) return;
    el.value = text;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
  };

  return (
    <form
      ref={formRef}
      onSubmit={submit}
      onDragOver={(e) => hasFiles && e.preventDefault()}
      onDrop={(e) => {
        if (!hasFiles) return;
        e.preventDefault();
        if (addImages(Array.from(e.dataTransfer.files))) return;
        // An image dragged from another tab often comes as a link; keep it in the links field.
        const link = e.dataTransfer.getData("text/uri-list").split("\n")[0]?.trim();
        const links = formRef.current?.elements.namedItem("links") as HTMLInputElement | null;
        if (link && links) links.value = links.value ? `${links.value} ${link}` : link;
      }}
    >
      <p className="eyebrow">{solo ? "The project" : trade ? "The job" : "The project"}</p>
      <div className="group">
        {(isDesigner || businesses.length > 1) && !trade && (
          <div className="row">
            <label htmlFor="business_id">{isDesigner ? "Business" : "For"}</label>
            <div className="ctl">
              <select id="business_id" name="business_id" required value={mine ? "self" : biz} onChange={(e) => { const own = e.target.value === "self"; setMine(own); if (!own) setBiz(e.target.value); setTell([]); }}>
                {businesses.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
                {isDesigner && <option value="self">{MY_BUSINESS} (in-house)</option>}
              </select>
            </div>
          </div>
        )}
        {!isDesigner && businesses.length <= 1 && <input type="hidden" name="business_id" value={businesses[0]?.id ?? ""} />}
        {canTell.length > 0 && (
          <div className="row">
            <span className="k">Tell</span>
            <div className="ctl"><TellPicker people={canTell} value={tell} onChange={setTell} /></div>
          </div>
        )}
        {core.filter((c) => !c.hidden && !(mine && isContact(c.key))).map((c) => (
          <div className="row" key={c.key}>
            <label htmlFor={c.key}>{c.label}</label>
            <div className="ctl">
              {c.key === "customer" ? (
                <>
                  <input id="customer" name="customer" ref={customerRef} required list="customers" autoComplete="off" placeholder={c.hint || undefined} onChange={(e) => pickCustomer(e.target.value)} />
                  <datalist id="customers">
                    {isDesigner && <option value={MY_BUSINESS} />}
                    {businesses.map((b) => <option key={b.id} value={b.name} />)}
                  </datalist>
                  {known && <div className="when">Saved {trade ? "customer" : "business"}: their details are filled in below. Changes save onto their profile.</div>}
                  {isDesigner && (mine
                    ? <div className="when">In-house: a job for your own business. No customer is added.</div>
                    : <button type="button" className="link when" onClick={() => { if (customerRef.current) customerRef.current.value = MY_BUSINESS; setMine(true); }}>It&apos;s for my business</button>)}
                </>
              ) : c.key === "contact" ? (
                <input id="contact" name="contact_person" autoComplete="off" placeholder={c.hint || undefined} />
              ) : c.key === "phone" ? (
                <input id="phone" name="phone" type="tel" placeholder={c.hint || undefined} />
              ) : c.key === "email" ? (
                <input id="email" name="cust_email" type="email" placeholder={c.hint || undefined} />
              ) : c.key === "address" ? (
                <input id="address" name="cust_address" placeholder={c.hint || undefined} />
              ) : c.key === "title" ? (
                <input id="title" name="title" required placeholder={c.hint || undefined} />
              ) : c.key === "type" ? (
                <select id="type" name="type" value={type} onChange={(e) => setType(e.target.value)}>
                  {types.map((t) => <option key={t.id}>{t.name}</option>)}
                </select>
              ) : c.key === "deadline" ? (
                <input id="deadline" name="deadline" type="date" required min={todayISO()} value={deadline} onChange={(e) => setDeadline(e.target.value)} />
              ) : (
                <select id="priority" name="priority">
                  {PRIORITIES.map((p) => <option key={p}>{p}</option>)}
                </select>
              )}
            </div>
          </div>
        ))}
      </div>
      <p className="foot">
        {picked.length > 0 && `${names(picked)} will get an email and a phone alert now, and again with each draft you share and when it's ready for review or finished. `}
        {core.some((c) => c.key === "deadline" && !c.hidden) && `${type} jobs need about ${lead} working days.`}
        {tight ? (isDesigner ? " That deadline is tight." : ` That deadline is tight, so ${ownerName} may come back to you about timing.`) : ""}
      </p>

      {helper && <BriefHelper type={type} readIdea={readIdea} applyBrief={briefField ? applyBrief : null} canAddImages={hasFiles} />}

      {groups.map((g, i) => (
        <div key={`${g.title}-${i}`}>
          <p className="eyebrow">{g.title ?? "Details"}</p>
          <div className="group">
            {g.fields.map((f) => (
              <FieldInput key={f.key} field={f} value={f.key === "requester_name" && !isDesigner ? defaultName : undefined} itemise={isDesigner} />
            ))}
          </div>
        </div>
      ))}

      {extra.length > 0 && (
        <>
          <p className="eyebrow">Added images</p>
          <div className="ref-tray">
            {extra.map((x, i) => (
              <span key={x.url} className="ref-thumb">
                <img src={x.url} alt="" />
                <button type="button" aria-label="Remove image" onClick={() => setExtra((xs) => xs.filter((_, j) => j !== i))}>×</button>
              </span>
            ))}
          </div>
        </>
      )}
      {error && <p className="error">{error}</p>}
      {done && <p className="foot" style={{ color: "var(--green)", fontWeight: 600 }}>{done}</p>}
      <button className="btn wide" disabled={busy}>{busy ? "Saving…" : trade ? `Add ${job.toLowerCase()}` : isDesigner ? "Add request" : "Send request"}</button>
    </form>
  );
}
