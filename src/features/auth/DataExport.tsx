import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, Download, FileArchive, Paperclip } from "lucide-react";
import { useState } from "react";
import { Skeleton } from "../../components/Skeleton";
import { ApiError, dataExportApi, type DataExport as Export } from "../../liveApi";
import type { Principal } from "../../types";
import { Switch } from "./SecuritySettings";

const KEY = ["data-exports"];
const when = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const clock = new Intl.DateTimeFormat("en-AU", { hour: "numeric", minute: "2-digit" });

const statusLabel: Record<Export["status"], { label: string; tone: string }> = {
  ready: { label: "Link works", tone: "bg-[#e3f5ec] text-[#16815e]" },
  expired: { label: "Link ran out", tone: "bg-[#ebf0ed] text-muted" },
  used_up: { label: "All downloads used", tone: "bg-[#ebf0ed] text-muted" },
  revoked: { label: "Link cancelled", tone: "bg-[#ebf0ed] text-muted" },
};

/**
 * Export all business data. Owners only: a ZIP of spreadsheet (CSV) files, one per kind of record, plus the files the
 * team uploaded. The link is emailed to the owner who asks; it can also be downloaded here straight away.
 */
export function DataExport({ principal }: { principal: Principal }) {
  const queryClient = useQueryClient();
  const overview = useQuery({ queryKey: KEY, queryFn: dataExportApi.list, retry: false });
  const [includeFiles, setIncludeFiles] = useState(true);
  const [message, setMessage] = useState<{ tone: "error" | "ok"; text: string } | null>(null);
  const problem = (cause: unknown, fallback: string) => setMessage({ tone: "error", text: cause instanceof ApiError ? cause.message : fallback });

  const ask = useMutation({
    mutationFn: () => dataExportApi.request(includeFiles),
    onMutate: () => setMessage(null),
    onSuccess: (result) => setMessage({ tone: "ok", text: result.emailed ? `Your export is ready. We’ve emailed a download link to ${principal.email}, or download it now.` : "Your export is ready. Email isn’t set up on this server, so download it here." }),
    onError: (cause) => problem(cause, "The export couldn’t be started. Try again."),
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
  const download = useMutation({
    mutationFn: (id: string) => dataExportApi.link(id),
    onMutate: () => setMessage(null),
    onSuccess: (result) => { dataExportApi.start(result.downloadPath); window.setTimeout(() => void queryClient.invalidateQueries({ queryKey: KEY }), 2_000); },
    onError: (cause) => { problem(cause, "The download couldn’t be started. Try again."); void queryClient.invalidateQueries({ queryKey: KEY }); },
  });
  const cancel = useMutation({
    mutationFn: (id: string) => dataExportApi.cancel(id),
    onMutate: () => setMessage(null),
    onSuccess: () => setMessage({ tone: "ok", text: "That link is cancelled. It no longer downloads anything." }),
    onError: (cause) => problem(cause, "The link couldn’t be cancelled. Try again."),
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });

  if (overview.isLoading) return <Skeleton className="h-40 w-full rounded-xl" />;
  if (overview.isError || !overview.data) {
    return <p className="m-0 rounded-xl bg-[#f4f7f5] p-3 text-[12.5px] leading-5 text-muted">Exporting needs the latest database update. Ask whoever manages your VivaWorkbench deployment to apply it.</p>;
  }
  const data = overview.data;
  const waitUntil = data.nextRequestAt && Date.parse(data.nextRequestAt) > Date.now() ? data.nextRequestAt : undefined;

  return (
    <div className="grid gap-3">
      <p className="m-0 text-[13px] leading-5 text-copy">
        Download a copy of everything your business keeps here: participants, plans and budgets, staff and credentials, the roster and timesheets, shift notes, incidents, policies and who acknowledged them, homes, enquiries, recruitment, and invoices. Each kind of record is a spreadsheet (CSV) file in one ZIP, with a guide to what’s inside.
      </p>

      <div className="flex items-start gap-3 rounded-xl border border-line p-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#f4f6f5] text-ink"><Paperclip size={18} /></span>
        <div className="min-w-0 flex-1">
          <strong className="block text-[13.5px] font-semibold text-ink">Include uploaded files</strong>
          <span className="mt-0.5 block text-[12.5px] leading-5 text-muted">Participant and home documents, policy files, applicant resumes, claim receipts and voice notes. The download is larger and takes longer.</span>
        </div>
        <Switch label="Include uploaded files" on={includeFiles} disabled={ask.isPending} onChange={setIncludeFiles} />
      </div>

      <p className="m-0 flex gap-2 rounded-xl border border-[#f0d9a8] bg-[#fdf7e9] p-3 text-[12.5px] leading-5 text-[#6b5110]"><CircleAlert className="mt-0.5 size-4 shrink-0" />The export holds personal and health information. The link goes only to you, works for {data.linkHours} hours and up to {data.maxDownloads} downloads, and the other owners are told an export was made.</p>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="primary-button" disabled={ask.isPending || Boolean(waitUntil)} onClick={() => ask.mutate()}><FileArchive size={15} />{ask.isPending ? "Preparing…" : "Export your data"}</button>
        {waitUntil && <span className="text-[12.5px] text-muted">One export an hour. You can ask again after {clock.format(new Date(waitUntil))}.</span>}
        {!waitUntil && !data.emailReady && <span className="text-[12.5px] text-muted">Email isn’t set up on this server, so download the export here.</span>}
      </div>

      {message && <p role={message.tone === "error" ? "alert" : "status"} className={`m-0 rounded-lg p-3 text-[12.5px] ${message.tone === "error" ? "border border-danger/20 bg-danger/5 text-danger" : "bg-[#e3f5ec] text-[#16815e]"}`}>{message.text}</p>}

      {data.items.length > 0 && (
        <ul className="m-0 grid list-none gap-2 p-0" aria-label="Recent exports">
          {data.items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line p-3">
              <span className="min-w-0 flex-1">
                <strong className="block text-[13px] font-semibold text-ink">{when.format(new Date(item.createdAt))} · {item.requestedByName}</strong>
                <span className="block text-[12px] text-muted">{item.includeFiles ? "With uploaded files" : "Records only"} · {item.downloads} of {data.maxDownloads} downloads{item.status === "ready" ? ` · link works until ${when.format(new Date(item.expiresAt))}` : ""}</span>
              </span>
              <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${statusLabel[item.status].tone}`}>{statusLabel[item.status].label}</span>
              {item.status === "ready" && <>
                <button type="button" className="secondary-button min-h-9!" disabled={download.isPending} onClick={() => download.mutate(item.id)}><Download size={15} />Download</button>
                <button type="button" className="border-0 bg-transparent p-0 text-[12.5px] font-semibold text-danger hover:underline disabled:opacity-50" disabled={cancel.isPending} onClick={() => cancel.mutate(item.id)}>Cancel link</button>
              </>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
