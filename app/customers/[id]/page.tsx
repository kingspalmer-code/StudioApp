import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import SendCustomerLink from "@/components/SendCustomerLink";
import BizBadge from "@/components/BizBadge";
import Shell from "@/components/Shell";
import TicketRow from "@/components/TicketRow";
import SaveForm from "@/components/SaveForm";
import Submit from "@/components/Submit";
import { formatDate, isDone, money, sortQueue } from "@/lib/priority";
import { requireMember } from "@/lib/session";
import { LIST_COLUMNS, type ListTicket } from "@/lib/types";
import { deleteCustomer, saveCustomer } from "../../settings/actions";
import LogoPicker from "./LogoPicker";

type Doc = { id: number; ticket_id: number | null; kind: "quote" | "invoice"; number: number; total: number; status: string; issued_on: string };

// Older work shows its year, so last November's banner doesn't read as this month's.
const dated = (d: string) => {
  const day = d.length === 10 ? `${d}T12:00:00` : d;
  const year = new Date(day).getFullYear();
  return year === new Date().getFullYear() ? formatDate(d) : `${formatDate(d)} ${year}`;
};

const DOC_STATUS: Record<string, string> = { draft: "Draft", sent: "Sent", accepted: "Accepted", paid: "Paid" };

// One customer's profile: who to talk to, where invoices go, their logo, what's on now and
// everything done for them before. Opened from the client list in the sidebar or from Customers.
export default async function CustomerProfile({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, businesses, ctx, terms, workspace, shell, viewing } = await requireMember(["designer"], "clients");
  if (workspace.kind === "solo") redirect("/queue");
  const b = businesses.find((x) => x.id === id);
  if (!b) notFound();

  const { data } = await supabase.from("tickets").select(LIST_COLUMNS).eq("business_id", id).order("created_at", { ascending: false }).returns<ListTicket[]>();
  const jobs = data ?? [];
  const ids = jobs.map((j) => j.id);
  const { data: docRows } = ids.length
    ? await supabase.from("documents").select("id, ticket_id, kind, number, total, status, issued_on").in("ticket_id", ids).order("issued_on", { ascending: false }).returns<Doc[]>()
    : { data: [] as Doc[] };
  const docs = docRows ?? [];

  const current = sortQueue(jobs.filter((j) => !isDone(j, ctx)), ctx);
  const finished = jobs
    .filter((j) => isDone(j, ctx))
    .sort((x, y) => (y.delivered_at ?? y.updated_at).localeCompare(x.delivered_at ?? x.updated_at));
  const invoices = docs.filter((d) => d.kind === "invoice");
  const invoiced = invoices.reduce((n, d) => n + Number(d.total || 0), 0);
  const since = jobs.length ? jobs[jobs.length - 1].created_at : null;
  const title = (tid: number | null) => jobs.find((j) => j.id === tid)?.title ?? "";
  const editable = !viewing;

  return (
    <Shell {...shell}>
      <p className="eyebrow" style={{ textTransform: "none", letterSpacing: 0 }}><Link href="/customers">‹ {terms.Clients}</Link></p>
      <div className="profile-head">
        {editable ? <LogoPicker id={b.id} name={b.name} logo={b.logo_url ?? ""} /> : <BizBadge biz={b} size={56} />}
        <div className="profile-title">
          <h1 className="large">{b.name}</h1>
          <p className="sub">
            {[
              b.contact_name ? `Contact: ${b.contact_name}` : null,
              current.length ? `${current.length} on now` : "Nothing on now",
              `${finished.length} finished`,
              since ? `${terms.Client} since ${dated(since)}` : null,
            ].filter(Boolean).join(" · ")}
          </p>
          <div className="profile-quick">
              {b.phone && (
                <a className="btn plain small" href={`tel:${b.phone.replace(/\s+/g, "")}`}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 4h3.5l1.5 4-2 1.5a11 11 0 0 0 6.5 6.5l1.5-2 4 1.5V19a1.5 1.5 0 0 1-1.5 1.5A15.5 15.5 0 0 1 3.5 5.5 1.5 1.5 0 0 1 5 4Z" /></svg>
                  Call
                </a>
              )}
              {b.email && (
                <a className="btn plain small" href={`mailto:${b.email}`}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="13" rx="2" /><path d="m4 7 8 6 8-6" /></svg>
                  Email
                </a>
              )}
              <Link className="btn plain small" href={`/queue?view=list&biz=${b.slug}`}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" /></svg>
                In {terms.Jobs}
              </Link>
          </div>
        </div>
      </div>

      <div className="cols profile-cols">
        <div>
          <SaveForm action={saveCustomer.bind(null, b.id)} saved={`${terms.Client} saved`}>
            <p className="eyebrow">Details</p>
            <div className="group">
              <div className="row"><label htmlFor="p-name">Name</label><div className="ctl"><input id="p-name" name="name" defaultValue={b.name} required disabled={!editable} /></div></div>
              <div className="row"><label htmlFor="p-contact">Contact person</label><div className="ctl"><input id="p-contact" name="contact_name" defaultValue={b.contact_name ?? ""} placeholder="Who you deal with there" autoComplete="off" disabled={!editable} /></div></div>
              <div className="row"><label htmlFor="p-phone">Phone</label><div className="ctl"><input id="p-phone" name="phone" type="tel" defaultValue={b.phone ?? ""} disabled={!editable} /></div></div>
              <div className="row"><label htmlFor="p-email">Email</label><div className="ctl"><input id="p-email" name="email" type="email" defaultValue={b.email ?? ""} disabled={!editable} /></div></div>
              <div className="row stack"><label htmlFor="p-address">Address</label><textarea id="p-address" name="address" rows={2} defaultValue={b.address ?? ""} disabled={!editable} /></div>
            </div>
            <p className="eyebrow">Invoicing</p>
            <div className="group">
              <div className="row stack"><label htmlFor="p-invoice">Invoice address</label><textarea id="p-invoice" name="invoice_address" rows={3} defaultValue={b.invoice_address ?? ""} placeholder="Leave blank to use the address above" disabled={!editable} /></div>
            </div>
            <p className="foot">New invoices for {b.name} start with this address{b.contact_name ? `, made out to ${b.contact_name}` : ""}.</p>
            <p className="eyebrow">Notes</p>
            <div className="group">
              <div className="row stack"><textarea name="notes" aria-label="Notes" rows={4} defaultValue={b.notes ?? ""} placeholder="Anything worth remembering: how they like to be contacted, sizes, their colours" disabled={!editable} /></div>
            </div>
            {editable && <Submit className="btn wide" style={{ marginTop: 14 }}>Save</Submit>}
          </SaveForm>
          {editable && workspace.kind === "trade" && b.email && <div className="group" style={{ marginTop: 18 }}><SendCustomerLink id={b.id} name={b.name} /></div>}
          {editable && jobs.length === 0 && (
            <form action={deleteCustomer.bind(null, b.id)} style={{ textAlign: "center", marginTop: 14 }}>
              <Submit className="link" style={{ color: "var(--red)" }}>Delete {terms.client}</Submit>
            </form>
          )}
        </div>

        <div>
          <p className="eyebrow">On now</p>
          <div className="group">
            {current.map((t) => <TicketRow key={t.id} t={t} biz={b} ctx={ctx} showBusiness={false} />)}
            {!current.length && <div className="empty">Nothing on for {b.name} right now.</div>}
          </div>

          <p className="eyebrow">Work history</p>
          <div className="group">
            {finished.map((t) => {
              const paid = t.paid_amount ?? null;
              return (
                <Link key={t.id} href={`/tickets/${t.id}`} className="row history-row">
                  <span className="history-date">{dated(t.delivered_at ?? t.updated_at)}</span>
                  <span className="ctl">
                    <span className="history-title">{t.title}</span>
                    <span className="when">{t.type}</span>
                  </span>
                  <span className="when history-money">{paid ? `${money(paid)} paid` : t.quote_amount ? money(t.quote_amount) : ""}</span>
                  <span className="chev" aria-hidden="true">›</span>
                </Link>
              );
            })}
            {!finished.length && <div className="empty">Finished {terms.jobs} for {b.name} build up here.</div>}
          </div>

          {docs.length > 0 && (
            <>
              <p className="eyebrow">Quotes and invoices</p>
              <div className="group">
                {docs.map((d) => (
                  <Link key={d.id} href={`/documents/${d.id}`} className="row history-row">
                    <span className="history-date">{dated(d.issued_on)}</span>
                    <span className="ctl">
                      <span className="history-title">{d.kind === "invoice" ? "Invoice" : "Quote"} {d.number}</span>
                      {title(d.ticket_id) && <span className="when">{title(d.ticket_id)}</span>}
                    </span>
                    <span className="when history-money">{money(Number(d.total))} · {DOC_STATUS[d.status] ?? d.status}</span>
                    <span className="chev" aria-hidden="true">›</span>
                  </Link>
                ))}
              </div>
              {invoices.length > 0 && <p className="foot">{invoices.length} {invoices.length === 1 ? "invoice" : "invoices"}, {money(invoiced)} in total.</p>}
            </>
          )}
        </div>
      </div>
    </Shell>
  );
}
