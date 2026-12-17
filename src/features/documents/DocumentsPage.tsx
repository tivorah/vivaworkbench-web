/**
 * Policies: the business's policies and procedures.
 * - Everyone: "To read" (documents they must read and acknowledge) and the library of every document in use.
 * - Compliance: the register, with versions, review dates, who has read what, reminders and the evidence export.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, ArchiveRestore, BellRing, CalendarCheck2, Check, ChevronDown, Download, Eye, FileCheck2, FilePlus2, FileUp, PencilLine, Search, Send, Trash2, TriangleAlert, X } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { forgetLinkParam, readLinkParam } from "../onboarding/model";
import { CountUp } from "../../components/CountUp";
import { PageHeader } from "../../components/PageHeader";
import { Skeleton } from "../../components/Skeleton";
import { documentsApi, type ControlledDocument, type DocumentReadState, type MyDocument } from "../../liveApi";
import { dangerButton, Modal, notify } from "../access/live/shared";
import { DocumentFormModal, PublishModal, ReviewedModal, UploadVersionModal } from "./forms";
import { areaLabels, fileSize, kindLabels, openVersion, Pill, problem, ReadBar, readMeta, reviewMeta, roleLabels, saveBlob, showDate, showDay, showStamp, statusMeta } from "./model";

type Tab = "register" | "reading";
type Filter = "all" | "attention" | "review" | "unread" | "draft" | "archived";
type Dialog = { kind: "add" } | { kind: "edit" | "upload" | "publish" | "reviewed" | "delete"; document: ControlledDocument };

const Tile = ({ label, value, note, colour, loading }: { label: string; value: string; note: string; colour?: string; loading: boolean }) => (
  <div className="summary-card">
    <p className="text-[13px] font-medium text-muted">{label}</p>
    <strong className="mb-1.5 mt-3 block text-[26px] font-semibold leading-none tracking-[-.03em] text-ink" style={colour ? { color: colour } : undefined}>{loading ? "…" : <CountUp value={value} />}</strong>
    <p className="text-xs leading-5 text-muted">{note}</p>
  </div>
);
const Chip = ({ active, label, count, onClick }: { active: boolean; label: string; count?: number; onClick: () => void }) => (
  <button type="button" aria-pressed={active} onClick={onClick} className={`rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${active ? "border-ink bg-ink text-[#fff]" : "border-line bg-white text-copy hover:border-[#c3ccc7]"}`}>
    {label}{count !== undefined && <> <span className={active ? "opacity-70" : "text-muted"}>{count}</span></>}
  </button>
);
const EmptyState = ({ title, copy, action }: { title: string; copy: string; action?: ReactNode }) => (
  <div className="grid min-h-64 place-content-center justify-items-center gap-3 rounded-2xl border border-dashed border-[#cfd6d2] bg-[#fbfcfb] p-8 text-center">
    <span className="grid size-16 place-items-center rounded-full bg-white text-ink shadow-sm" aria-hidden><FileCheck2 className="size-7" /></span>
    <strong className="text-[16px] font-semibold text-ink">{title}</strong>
    <p className="m-0 max-w-[52ch] text-[13.5px] leading-6 text-muted">{copy}</p>
    {action}
  </div>
);
const needsLook = (document: ControlledDocument) => document.status !== "archived" && (document.reviewState === "overdue" || document.reviewState === "due_soon" || document.readers.overdue > 0 || Boolean(document.draft));
const audienceText = (document: ControlledDocument) => document.audience === "everyone" ? "Everyone" : document.audience === "nobody" ? "Nobody (reference only)"
  : document.audience === "roles" ? document.audienceRoles.map((role) => roleLabels[role]).join(", ") : `${document.audienceUserIds.length} chosen ${document.audienceUserIds.length === 1 ? "person" : "people"}`;

// ── The register ──
function DocumentDetail({ document, manage, emailReady, today, onDialog }: { document: ControlledDocument; manage: boolean; emailReady: boolean; today: string; onDialog: (dialog: Dialog) => void }) {
  const client = useQueryClient();
  const detail = useQuery({ queryKey: ["documents", "detail", document.id], queryFn: () => documentsApi.get(document.id), staleTime: 15_000 });
  const [who, setWho] = useState<"all" | DocumentReadState>("all");
  const refresh = () => client.invalidateQueries({ queryKey: ["documents"] });
  const run = useMutation({
    mutationFn: async (action: "discard" | "archive" | "restore" | "remind") => {
      if (action === "discard") { await documentsApi.discardDraft(document.id); return "Draft discarded."; }
      if (action === "remind") { const result = await documentsApi.remind(document.id); return result.sent ? `Reminder emailed to ${result.sent} ${result.sent === 1 ? "person" : "people"}.` : "Nobody needed a reminder."; }
      await documentsApi.archive(document.id, action === "archive");
      return action === "archive" ? `${document.reference} archived.` : `${document.reference} restored.`;
    },
    onSuccess: (message) => { void refresh(); notify(message); },
    onError: (cause) => notify(problem(cause, "That did not work. Try again.")),
  });
  const open = (versionId: string, fileName: string) => openVersion(document.id, versionId, fileName).catch((cause) => notify(problem(cause, `${fileName} could not be opened.`)));
  const evidence = () => documentsApi.evidence(document.id).then((blob) => saveBlob(blob, `${document.reference}-acknowledgements-${today}.csv`)).catch((cause) => notify(problem(cause, "The evidence could not be exported.")));
  const people = detail.data?.people ?? [];
  const count = (state: DocumentReadState) => people.filter((person) => person.state === state).length;
  const visible = people.filter((person) => who === "all" || person.state === who);
  const waiting = document.readers.required - document.readers.acknowledged;
  const facts: Array<[string, string]> = [
    ["Owner", document.ownerName ?? "No owner yet"], ["Kind", kindLabels[document.kind]], ["Area", areaLabels[document.area]],
    ["Review every", document.reviewMonths % 12 === 0 ? `${document.reviewMonths / 12} ${document.reviewMonths === 12 ? "year" : "years"}` : `${document.reviewMonths} months`],
    ["Last reviewed", showDay(document.lastReviewedOn, today)], ["Next review", showDay(document.nextReviewOn, today)],
    ["Who must read it", audienceText(document)], ["Time to read", `${document.acknowledgeWithinDays} days from publishing`],
  ];
  return (
    <div className="border-t border-line">
      {manage && (
        <div className="flex flex-wrap gap-2 border-b border-line bg-[#fbfcfb] px-5 py-3">
          {document.draft && <button type="button" className="primary-button" onClick={() => onDialog({ kind: "publish", document })}><Send className="size-3.5" />Publish version {document.draft.versionNo}</button>}
          {document.status !== "archived" && <button type="button" className="secondary-button" onClick={() => onDialog({ kind: "upload", document })}><FileUp className="size-3.5" />{document.current || document.draft ? "Upload new version" : "Upload the file"}</button>}
          {document.status === "active" && <button type="button" className="secondary-button" onClick={() => onDialog({ kind: "reviewed", document })}><CalendarCheck2 className="size-3.5" />Mark as reviewed</button>}
          <button type="button" className="secondary-button" onClick={() => onDialog({ kind: "edit", document })}><PencilLine className="size-3.5" />Edit details</button>
          {document.status === "active" && waiting > 0 && emailReady && <button type="button" className="secondary-button" disabled={run.isPending} onClick={() => run.mutate("remind")}><BellRing className="size-3.5" />Remind {waiting === 1 ? "1 person" : `${waiting} people`}</button>}
          <span className="flex-1" />
          {document.draft && <button type="button" className="secondary-button" disabled={run.isPending} onClick={() => run.mutate("discard")}><X className="size-3.5" />Discard draft</button>}
          {document.status === "archived" ? <button type="button" className="secondary-button" disabled={run.isPending} onClick={() => run.mutate("restore")}><ArchiveRestore className="size-3.5" />Restore</button>
            : document.current ? <button type="button" className="secondary-button" disabled={run.isPending} onClick={() => run.mutate("archive")}><Archive className="size-3.5" />Archive</button>
              : <button type="button" className="secondary-button" onClick={() => onDialog({ kind: "delete", document })}><Trash2 className="size-3.5" />Delete</button>}
        </div>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-0 max-lg:grid-cols-1">
        <div className="grid content-start gap-5 border-line p-5 lg:border-r">
          {document.summary && <p className="m-0 text-[13.5px] leading-6 text-copy">{document.summary}</p>}
          <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-3 max-sm:grid-cols-1">
            {facts.map(([term, value]) => <div key={term} className="min-w-0"><dt className="text-[11.5px] font-semibold uppercase tracking-[.04em] text-muted">{term}</dt><dd className="m-0 mt-0.5 text-[13px] text-ink">{value}</dd></div>)}
          </dl>
          <div className="grid gap-2">
            <h3 className="m-0 text-[13px]! font-semibold! text-ink">Versions</h3>
            {detail.isLoading ? <Skeleton className="h-16 w-full rounded-lg" /> : !detail.data?.versions.length ? <p className="m-0 text-[13px] text-muted">No file yet. {manage ? "Upload it, then publish it when it is ready." : ""}</p> : (
              <ul className="m-0 grid list-none gap-1.5 p-0">
                {detail.data.versions.map((version) => (
                  <li key={version.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-line bg-white px-3 py-2.5">
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-2"><strong className="text-[13px] font-semibold text-ink">Version {version.versionNo}</strong>
                        <Pill className={version.status === "published" ? statusMeta.active.pill : version.status === "draft" ? "bg-[#fdf0e6] text-[#a24508]" : statusMeta.archived.pill}>{version.status === "published" ? "In use" : version.status === "draft" ? "Draft" : "Earlier"}</Pill>
                        {!version.needsAcknowledgement && version.versionNo > 1 && <span className="text-[11.5px] text-muted">small correction</span>}</span>
                      <span className="mt-0.5 block truncate text-[12px] text-muted">{version.changeSummary ? `${version.changeSummary} · ` : ""}{version.publishedAt ? `published ${showDate(version.publishedAt, today)}${version.publishedByName ? ` by ${version.publishedByName}` : ""}` : `uploaded ${showDate(version.createdAt, today)}${version.uploadedByName ? ` by ${version.uploadedByName}` : ""}`} · {fileSize(version.sizeBytes)}</span>
                    </span>
                    <button type="button" className="secondary-button" onClick={() => void open(version.id, version.fileName)}><Eye className="size-3.5" />Open</button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <div className="grid content-start gap-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="m-0 text-[13px]! font-semibold! text-ink">Who has read it</h3>
            <button type="button" className="secondary-button" onClick={() => void evidence()}><Download className="size-3.5" />Export evidence</button>
          </div>
          {document.status !== "active" ? <p className="m-0 text-[13px] text-muted">{document.status === "draft" ? "People are asked to read it once it is published." : "Archived: nobody is asked to read it. Earlier acknowledgements are kept in the export."}</p>
            : !document.required ? <p className="m-0 text-[13px] text-muted">Nobody is asked to acknowledge this document.</p> : (
              <>
                <div className="grid gap-1.5"><ReadBar done={document.readers.acknowledged} required={document.readers.required} overdue={document.readers.overdue} />
                  <span className="text-[12.5px] text-copy">{document.readers.acknowledged} of {document.readers.required} have read version {document.required.versionNo}{document.readers.overdue ? <span className="font-semibold text-[#b23a52]"> · {document.readers.overdue} overdue</span> : ""}</span></div>
                <div className="flex flex-wrap gap-1.5">
                  <Chip active={who === "all"} label="Everyone" count={people.length} onClick={() => setWho("all")} />
                  <Chip active={who === "overdue"} label="Overdue" count={count("overdue")} onClick={() => setWho("overdue")} />
                  <Chip active={who === "to_read"} label="To read" count={count("to_read")} onClick={() => setWho("to_read")} />
                  <Chip active={who === "acknowledged"} label="Read" count={count("acknowledged")} onClick={() => setWho("acknowledged")} />
                </div>
                {detail.isLoading ? <Skeleton className="h-40 w-full rounded-lg" /> : (
                  <ul className="m-0 grid max-h-[340px] list-none gap-0 overflow-y-auto rounded-lg border border-line bg-white p-0">
                    {visible.map((person) => (
                      <li key={person.userId} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-line px-3 py-2 last:border-b-0">
                        <span className="min-w-0"><strong className="block truncate text-[13px] font-medium text-ink">{person.name}</strong>
                          <span className="block truncate text-[11.5px] text-muted">{roleLabels[person.role].replace(/s$/, "")} · {person.state === "acknowledged" ? `read ${showStamp(person.acknowledgedAt)}${person.acknowledgedVersionNo && document.current && person.acknowledgedVersionNo < document.current.versionNo ? ` (version ${person.acknowledgedVersionNo})` : ""}` : person.openedAt ? `opened ${showDate(person.openedAt, today)}, not yet confirmed` : person.dueAt ? `due ${showDate(person.dueAt, today)}` : "not opened"}</span></span>
                        <Pill className={readMeta[person.state].pill}>{readMeta[person.state].label}</Pill>
                      </li>
                    ))}
                    {!visible.length && <li className="px-3 py-5 text-center text-[12.5px] text-muted">Nobody here.</li>}
                  </ul>
                )}
              </>
            )}
        </div>
      </div>
    </div>
  );
}

function DocumentRow({ document, open, manage, emailReady, today, onToggle, onDialog }: { document: ControlledDocument; open: boolean; manage: boolean; emailReady: boolean; today: string; onToggle: () => void; onDialog: (dialog: Dialog) => void }) {
  const review = reviewMeta[document.reviewState];
  return (
    <li className="overflow-hidden rounded-xl border border-line bg-white">
      <button type="button" aria-expanded={open} onClick={onToggle} className="grid w-full cursor-pointer grid-cols-[minmax(0,1.5fr)_minmax(0,0.9fr)_minmax(0,1fr)_24px] items-center gap-5 border-0 bg-transparent px-4 py-3.5 text-left hover:bg-[#fbfcfb] max-md:grid-cols-[minmax(0,1fr)_24px]">
        <span className="min-w-0">
          <span className="flex items-center gap-2"><span className="shrink-0 text-[12px] font-semibold tabular-nums text-muted">{document.reference}</span><strong className="truncate text-[14px] font-semibold text-ink">{document.title}</strong><Pill className={statusMeta[document.status].pill}>{statusMeta[document.status].label}</Pill></span>
          <span className="mt-0.5 block truncate text-[12px] text-muted">{kindLabels[document.kind]} · {areaLabels[document.area]}{document.current ? ` · version ${document.current.versionNo}` : ""}{document.draft ? ` · draft ${document.draft.versionNo} waiting` : ""}</span>
        </span>
        <span className="min-w-0 max-md:hidden">
          <span className={`block text-[12.5px] font-semibold ${review.tone}`}>{document.status !== "active" ? "—" : review.label}</span>
          <span className="block text-[12px] text-muted">{document.nextReviewOn && document.status === "active" ? `${document.reviewState === "overdue" ? "was due" : "next"} ${showDay(document.nextReviewOn, today)}` : document.ownerName ?? "No owner"}</span>
        </span>
        <span className="grid gap-1.5 max-md:col-span-2 max-md:row-start-2">
          {document.status === "active" && document.required ? <>
            <ReadBar done={document.readers.acknowledged} required={document.readers.required} overdue={document.readers.overdue} />
            <span className="flex justify-between gap-3 text-[12px]"><span className={document.readers.overdue ? "font-semibold text-[#b23a52]" : "text-copy"}>{document.readers.overdue ? `${document.readers.overdue} overdue` : document.readers.percent === 100 ? "Everyone has read it" : `${document.readers.required - document.readers.acknowledged} still to read`}</span><span className="shrink-0 text-muted tabular-nums">{document.readers.acknowledged} of {document.readers.required}</span></span>
          </> : <span className="text-[12px] text-muted">{document.status === "draft" ? (document.draft ? "Ready to publish" : "No file yet") : document.status === "archived" ? "Not in use" : "Reference only"}</span>}
        </span>
        <ChevronDown className={`size-4 text-muted transition-transform max-md:col-start-2 max-md:row-start-1 ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <DocumentDetail document={document} manage={manage} emailReady={emailReady} today={today} onDialog={onDialog} />}
    </li>
  );
}

function Register({ emailReady, onDialog, openId, setOpenId }: { emailReady: boolean; onDialog: (dialog: Dialog) => void; openId?: string; setOpenId: (id?: string) => void }) {
  const query = useQuery({ queryKey: ["documents", "register"], queryFn: documentsApi.list, staleTime: 30_000, retry: false });
  const [filter, setFilter] = useState<Filter>("all");
  const [find, setFind] = useState("");
  const documents = query.data?.data ?? [];
  const today = query.data?.meta.today ?? new Date().toISOString().slice(0, 10);
  const manage = Boolean(query.data?.meta.manage);
  const inUse = documents.filter((document) => document.status === "active");
  const reviewsLate = inUse.filter((document) => document.reviewState === "overdue").length;
  const reviewsSoon = inUse.filter((document) => document.reviewState === "due_soon").length;
  const totals = inUse.reduce((sum, document) => ({ required: sum.required + document.readers.required, done: sum.done + document.readers.acknowledged, overdue: sum.overdue + document.readers.overdue }), { required: 0, done: 0, overdue: 0 });
  const matches: Record<Filter, (document: ControlledDocument) => boolean> = {
    all: (document) => document.status !== "archived", attention: needsLook, review: (document) => document.status === "active" && (document.reviewState === "overdue" || document.reviewState === "due_soon"),
    unread: (document) => document.status === "active" && document.readers.overdue > 0, draft: (document) => document.status === "draft" || Boolean(document.draft), archived: (document) => document.status === "archived",
  };
  const visible = useMemo(() => documents.filter((document) => matches[filter](document) && (!find.trim() || `${document.reference} ${document.title} ${document.ownerName ?? ""}`.toLowerCase().includes(find.trim().toLowerCase())))
    .sort((a, b) => Number(needsLook(b)) - Number(needsLook(a)) || a.reference.localeCompare(b.reference)), [documents, filter, find]);
  const chips: Array<{ id: Filter; label: string }> = [{ id: "all", label: "All" }, { id: "attention", label: "Needs a look" }, { id: "review", label: "Review due" }, { id: "unread", label: "Overdue to read" }, { id: "draft", label: "Drafts" }, { id: "archived", label: "Archived" }];
  return (
    <>
      <div className="summary-grid">
        <Tile loading={query.isLoading} label="In use" value={String(inUse.length)} note={`${documents.filter((document) => document.status === "draft").length} drafts · ${documents.filter((document) => document.status === "archived").length} archived`} />
        <Tile loading={query.isLoading} label="Reviews overdue" value={String(reviewsLate)} note={`${reviewsSoon} more due in 30 days`} colour={reviewsLate ? "#b23a52" : undefined} />
        <Tile loading={query.isLoading} label="Read and acknowledged" value={`${totals.required ? Math.floor((totals.done / totals.required) * 100) : 100}%`} note={`${totals.done} of ${totals.required} required reads`} />
        <Tile loading={query.isLoading} label="Overdue to read" value={String(totals.overdue)} note="People past their time to read" colour={totals.overdue ? "#b4480c" : undefined} />
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-x-1 gap-y-2">
        {chips.map((chip) => <Chip key={chip.id} active={filter === chip.id} label={chip.label} count={documents.filter(matches[chip.id]).length} onClick={() => setFilter(chip.id)} />)}
        <label className="ml-auto flex h-9 min-w-0 items-center gap-2 rounded-lg border border-[#d5dcd8] bg-white px-2.5 max-sm:w-full sm:w-[260px]">
          <Search className="size-4 text-[#9a9d94]" /><input className="min-w-0 flex-1 border-0 bg-transparent text-[13px] outline-0" value={find} onChange={(event) => setFind(event.target.value)} placeholder="Title, reference or owner…" aria-label="Search documents" />
          {find && <button type="button" aria-label="Clear search" className="grid size-6 place-items-center rounded border-0 bg-transparent text-muted" onClick={() => setFind("")}><X className="size-3.5" /></button>}
        </label>
      </div>
      {query.isLoading ? <div className="grid gap-2.5">{[0, 1, 2, 3].map((item) => <Skeleton key={item} className="h-[74px] w-full rounded-xl" />)}</div>
        : query.isError ? <div role="alert" className="rounded-2xl border border-warning/30 bg-warning/5 p-6 text-[14px] leading-6 text-copy"><strong className="font-semibold text-ink">The register could not be loaded.</strong> {problem(query.error, "Check your connection.")} <button className="border-0 bg-transparent p-0 font-semibold text-ink underline" onClick={() => void query.refetch()}>Try again</button></div>
        : !visible.length ? (documents.length ? <EmptyState title={find ? "Nothing matches that" : "Nothing here"} copy={find ? "Try the reference or part of the title." : "Every document in this view is up to date."} />
          : <EmptyState title="No policies yet" action={manage ? <button type="button" className="primary-button mt-1" onClick={() => onDialog({ kind: "add" })}><FilePlus2 className="size-4" />Add your first policy</button> : undefined} copy={manage ? "Add your policies and procedures: who owns each, how often it is reviewed and who must read it. Staff read and acknowledge them here, and you can export the record for your audit." : "Your compliance team has not added any yet."} />)
        : <ul className="stagger m-0 grid list-none gap-2.5 p-0">{visible.map((document) => <DocumentRow key={document.id} document={document} manage={manage} emailReady={emailReady} today={today} open={openId === document.id} onToggle={() => setOpenId(openId === document.id ? undefined : document.id)} onDialog={onDialog} />)}</ul>}
    </>
  );
}

// ── Reading (everyone) ──
function ReadingCard({ document, today }: { document: MyDocument; today: string }) {
  const client = useQueryClient();
  const [opened, setOpened] = useState(Boolean(document.openedAt));
  const [opening, setOpening] = useState(false);
  const acknowledge = useMutation({
    mutationFn: () => documentsApi.acknowledge(document.id),
    onSuccess: () => { void client.invalidateQueries({ queryKey: ["documents"] }); void client.invalidateQueries({ queryKey: ["notifications"] }); notify(`Thanks. ${document.reference} is recorded as read.`); },
    onError: (cause) => notify(problem(cause, "That could not be recorded. Try again.")),
  });
  const open = async () => {
    if (!document.current) return;
    setOpening(true);
    try { await openVersion(document.id, document.current.id, document.current.fileName); setOpened(true); }
    catch (cause) { notify(problem(cause, `${document.title} could not be opened.`)); }
    finally { setOpening(false); }
  };
  const asked = document.state === "to_read" || document.state === "overdue";
  return (
    <li className={`grid gap-3 rounded-xl border bg-white p-4 ${document.state === "overdue" ? "border-[#f0c9d1]" : "border-line"}`}>
      <div className="flex items-start justify-between gap-3">
        <span className="min-w-0">
          <span className="block text-[12px] font-semibold tabular-nums text-muted">{document.reference} · {kindLabels[document.kind]}</span>
          <strong className="mt-0.5 block text-[14.5px] font-semibold leading-5 text-ink">{document.title}</strong>
        </span>
        <Pill className={readMeta[document.state].pill}>{readMeta[document.state].label}</Pill>
      </div>
      {document.summary && <p className="m-0 line-clamp-3 text-[13px] leading-5 text-copy">{document.summary}</p>}
      <p className="m-0 text-[12px] text-muted">{areaLabels[document.area]}{document.current ? ` · version ${document.current.versionNo}` : ""}{asked && document.dueAt ? ` · ${document.state === "overdue" ? "was due" : "read by"} ${showDate(document.dueAt, today)}` : ""}{document.state === "acknowledged" && document.acknowledgedAt ? ` · read ${showDate(document.acknowledgedAt, today)}` : ""}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={asked && !opened ? "primary-button" : "secondary-button"} disabled={opening} onClick={() => void open()}><Eye className="size-3.5" />{opening ? "Opening…" : "Open"}</button>
        {asked && (
          <button type="button" className={opened ? "primary-button" : "secondary-button"} disabled={!opened || acknowledge.isPending} title={opened ? undefined : "Open it and read it first"} onClick={() => acknowledge.mutate()}>
            <Check className="size-3.5" />{acknowledge.isPending ? "Saving…" : "I have read and understood this"}
          </button>
        )}
      </div>
    </li>
  );
}

function Reading() {
  const query = useQuery({ queryKey: ["documents", "mine"], queryFn: documentsApi.mine, staleTime: 30_000, retry: false });
  const [find, setFind] = useState("");
  const items = (query.data?.data ?? []).filter((item) => !find.trim() || `${item.reference} ${item.title}`.toLowerCase().includes(find.trim().toLowerCase()));
  const today = query.data?.meta.today ?? new Date().toISOString().slice(0, 10);
  const toRead = items.filter((item) => item.state === "to_read" || item.state === "overdue");
  const rest = items.filter((item) => !toRead.includes(item));
  if (query.isLoading) return <div className="grid gap-2.5 sm:grid-cols-2">{[0, 1, 2, 3].map((item) => <Skeleton key={item} className="h-[150px] w-full rounded-xl" />)}</div>;
  if (query.isError) return <div role="alert" className="rounded-2xl border border-warning/30 bg-warning/5 p-6 text-[14px] leading-6 text-copy"><strong className="font-semibold text-ink">Policies could not be loaded.</strong> {problem(query.error, "Check your connection.")} <button className="border-0 bg-transparent p-0 font-semibold text-ink underline" onClick={() => void query.refetch()}>Try again</button></div>;
  if (!query.data?.data.length) return <EmptyState title="No policies to read" copy="When your business publishes its policies and procedures, they appear here. Anything you need to read and acknowledge is shown first." />;
  return (
    <div className="grid gap-6">
      <label className="flex h-9 min-w-0 items-center gap-2 self-end rounded-lg border border-[#d5dcd8] bg-white px-2.5 max-sm:w-full sm:ml-auto sm:w-[260px]">
        <Search className="size-4 text-[#9a9d94]" /><input className="min-w-0 flex-1 border-0 bg-transparent text-[13px] outline-0" value={find} onChange={(event) => setFind(event.target.value)} placeholder="Find a policy…" aria-label="Find a policy" />
      </label>
      <section className="grid gap-3">
        <h2 className="m-0 text-[15px]! font-semibold! text-ink">To read {toRead.length ? <span className="text-muted">{toRead.length}</span> : null}</h2>
        {toRead.length ? <ul className="stagger m-0 grid list-none gap-2.5 p-0 sm:grid-cols-2 xl:grid-cols-3">{toRead.map((item) => <ReadingCard key={item.id} document={item} today={today} />)}</ul>
          : <p className="m-0 flex items-center gap-2 rounded-xl border border-line bg-white p-4 text-[13.5px] text-copy"><Check className="size-4 text-[#16674b]" />You are up to date. Nothing is waiting for you to read.</p>}
      </section>
      {rest.length > 0 && (
        <section className="grid gap-3">
          <h2 className="m-0 text-[15px]! font-semibold! text-ink">Library <span className="text-muted">{rest.length}</span></h2>
          <ul className="m-0 grid list-none gap-2.5 p-0 sm:grid-cols-2 xl:grid-cols-3">{rest.map((item) => <ReadingCard key={item.id} document={item} today={today} />)}</ul>
        </section>
      )}
    </div>
  );
}

function DeleteModal({ document, onClose }: { document: ControlledDocument; onClose: () => void }) {
  const client = useQueryClient();
  const remove = useMutation({
    mutationFn: () => documentsApi.remove(document.id),
    onSuccess: () => { void client.invalidateQueries({ queryKey: ["documents"] }); notify(`${document.reference} deleted.`); onClose(); },
    onError: (cause) => notify(problem(cause, "It could not be deleted.")),
  });
  return (
    <Modal title={`Delete ${document.reference}?`} icon={Trash2} tone="danger" busy={remove.isPending} onClose={onClose} description={`${document.title} has never been published, so nothing else depends on it.`}
      footer={<><button type="button" className="secondary-button" onClick={onClose} disabled={remove.isPending}>Keep it</button><button type="button" className={dangerButton} onClick={() => remove.mutate()} disabled={remove.isPending}>{remove.isPending ? "Deleting…" : "Delete"}</button></>} />
  );
}

export function DocumentsPage() {
  const access = useQuery({ queryKey: ["documents", "access"], queryFn: documentsApi.access, staleTime: 60_000 });
  const register = Boolean(access.data?.read);
  const [chosen, setChosen] = useState<Tab>();
  const tab: Tab = chosen ?? (register ? "register" : "reading");
  const [dialog, setDialog] = useState<Dialog>();
  const [openId, setOpenId] = useState<string>();
  // `#/documents?action=add-policy` (from the set-up checklist) opens "Add a document" for people who manage policies.
  useEffect(() => {
    if (!access.data || readLinkParam("action", ["add-policy"] as const) === undefined) return;
    forgetLinkParam("action");
    if (access.data.manage) { setChosen("register"); setDialog({ kind: "add" }); }
  }, [access.data]);
  const mine = useQuery({ queryKey: ["documents", "mine"], queryFn: documentsApi.mine, staleTime: 30_000, retry: false, enabled: register });
  const waiting = (mine.data?.data ?? []).filter((item) => item.state === "to_read" || item.state === "overdue").length;
  return (
    <section className="page w-full max-w-none px-[clamp(12px,1.5vw,24px)] pb-14 pt-8 text-[13px]">
      <PageHeader category="Quality & compliance" title="Policies" description={register ? "Your policies and procedures: who owns each one, when it is next reviewed, and who has read and acknowledged the version in use." : "Your business's policies and procedures. Read the ones you are asked to, then confirm you have."}>
        {access.data?.manage && tab === "register" && <button type="button" className="primary-button" onClick={() => setDialog({ kind: "add" })}><FilePlus2 className="size-4" />Add a document</button>}
      </PageHeader>
      {access.data && !access.data.ready && (
        <div role="alert" className="mb-5 flex gap-3 rounded-xl border border-[#ecdcae] bg-[#fdf8e7] p-4 text-[13px] leading-6 text-[#6f5510]"><TriangleAlert className="mt-0.5 size-4 shrink-0" /><span><strong className="font-semibold">Policies need a database update.</strong> Ask whoever runs your VivaWorkbench to apply it.</span></div>
      )}
      {register && (
        <div role="tablist" aria-label="Policies" className="mb-5 flex gap-1 border-b border-line">
          {([["register", "Register"], ["reading", "My reading"]] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setChosen(id)} className={`-mb-px border-0 border-b-2 bg-transparent px-3 py-2.5 text-[13.5px] font-semibold transition-colors ${tab === id ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink"}`}>
              {label}{id === "reading" && waiting > 0 && <span className="ml-1.5 rounded-full bg-[#fdf0e6] px-1.5 py-0.5 text-[11px] text-[#a24508]">{waiting}</span>}
            </button>
          ))}
        </div>
      )}
      {access.isLoading ? <Skeleton className="h-[300px] w-full rounded-xl" /> : tab === "register" && register ? <Register emailReady={Boolean(access.data?.emailReady)} onDialog={setDialog} openId={openId} setOpenId={setOpenId} /> : <Reading />}
      {dialog?.kind === "add" && <DocumentFormModal onClose={() => setDialog(undefined)} onSaved={(id) => setOpenId(id)} />}
      {dialog?.kind === "edit" && <DocumentFormModal document={dialog.document} onClose={() => setDialog(undefined)} />}
      {dialog?.kind === "upload" && <UploadVersionModal document={dialog.document} onClose={() => setDialog(undefined)} />}
      {dialog?.kind === "publish" && <PublishModal document={dialog.document} emailReady={Boolean(access.data?.emailReady)} onClose={() => setDialog(undefined)} />}
      {dialog?.kind === "reviewed" && <ReviewedModal document={dialog.document} onClose={() => setDialog(undefined)} />}
      {dialog?.kind === "delete" && <DeleteModal document={dialog.document} onClose={() => setDialog(undefined)} />}
    </section>
  );
}
