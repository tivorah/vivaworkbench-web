import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MailCheck, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Skeleton } from "../../components/Skeleton";
import { liveApi, type SecuritySettings as Settings } from "../../liveApi";

const KEY = ["security-settings"];

export function Switch({ on, disabled, label, onChange }: { on: boolean; disabled?: boolean; label: string; onChange: (next: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-0 transition-colors duration-200 disabled:opacity-50 ${on ? "bg-brand-600" : "bg-[#d5dad7]"}`}>
      <span className={`inline-block size-5 rounded-full bg-white shadow-[0_1px_3px_rgba(20,22,26,.25)] transition-transform duration-200 ${on ? "translate-x-[22px]" : "translate-x-[2px]"}`} />
    </button>
  );
}

/** Two-step sign-in: this person's own switch, and (for owners and administrators) one that requires it for everyone. */
export function SecuritySettings() {
  const queryClient = useQueryClient();
  const settings = useQuery({ queryKey: KEY, queryFn: liveApi.securitySettings, retry: false });
  const [askPassword, setAskPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<{ tone: "error" | "ok"; text: string } | null>(null);

  // Switches change on screen first, and go back if the server says no.
  const optimistic = (patch: Partial<Settings>) => {
    const previous = queryClient.getQueryData<Settings>(KEY);
    if (previous) queryClient.setQueryData<Settings>(KEY, { ...previous, ...patch });
    return { previous };
  };
  const rollback = (context?: { previous?: Settings }) => { if (context?.previous) queryClient.setQueryData(KEY, context.previous); };

  const mine = useMutation({
    mutationFn: (input: { emailCode: boolean; password?: string }) => liveApi.saveSecuritySettings(input),
    onMutate: (input) => { setMessage(null); return optimistic({ emailCode: input.emailCode }); },
    onError: (problem: Error, _input, context) => { rollback(context); setMessage({ tone: "error", text: problem.message }); },
    onSuccess: (result) => {
      setAskPassword(false); setPassword("");
      setMessage({ tone: "ok", text: result.emailCode ? "Two-step sign-in is on. Next time you sign in, we’ll email you a code." : "Two-step sign-in is off for your account." });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
  const business = useMutation({
    mutationFn: (on: boolean) => liveApi.saveOrganisationSecurity(on),
    onMutate: (on) => { setMessage(null); return optimistic({ organisationRequires: on }); },
    onError: (problem: Error, _on, context) => { rollback(context); setMessage({ tone: "error", text: problem.message }); },
    onSuccess: (result) => setMessage({ tone: "ok", text: result.requireTwoStep ? "Everyone in this business now needs an emailed code to sign in." : "Two-step sign-in is now each person’s choice." }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });

  if (settings.isLoading) return <Skeleton className="h-28 w-full rounded-xl" />;
  const data = settings.data;
  if (!data || !data.available) {
    return <p className="m-0 rounded-xl bg-[#f4f7f5] p-3 text-[12.5px] leading-5 text-muted">Two-step sign-in needs the latest database update. Ask whoever manages your VivaWorkbench deployment to apply it.</p>;
  }
  const enforced = data.organisationRequires || data.requiredByAnotherBusiness;
  const toggleMine = (next: boolean) => {
    if (next) return mine.mutate({ emailCode: true });
    setAskPassword(true); setMessage(null);
  };
  const confirmOff = (event: FormEvent) => { event.preventDefault(); mine.mutate({ emailCode: false, password }); };

  return (
    <div className="grid gap-3">
      <div className="flex items-start gap-3 rounded-xl border border-line p-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#f4f6f5] text-ink"><MailCheck size={18} /></span>
        <div className="min-w-0 flex-1">
          <strong className="block text-[13.5px] font-semibold text-ink">Two-step sign-in by email</strong>
          <span className="mt-0.5 block text-[12.5px] leading-5 text-muted">
            After your password, we email a 6-digit code to your sign-in address. Someone who learns your password still can’t get in.
            {enforced && <> <strong className="font-semibold text-copy">{data.organisationRequires ? "Required by this business." : "Required by another business you work for."}</strong></>}
          </span>
          {!data.emailReady && <span className="mt-2 block text-[12px] text-danger">Email isn’t set up on this server yet, so codes can’t be sent.</span>}
        </div>
        <Switch label="Two-step sign-in for my account" on={data.emailCode || enforced} disabled={enforced || mine.isPending || (!data.emailCode && !data.emailReady)} onChange={toggleMine} />
      </div>

      {askPassword && (
        <form onSubmit={confirmOff} className="grid gap-2 rounded-xl border border-[#dfe4e1] bg-[#fafbfa] p-4 sm:grid-cols-[1fr_auto_auto] sm:items-end">
          <label className="grid gap-1.5 text-[12.5px] font-medium text-ink">Enter your password to switch this off
            <input autoFocus type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} className="workspace-field" />
          </label>
          <button type="submit" disabled={mine.isPending || !password} className="primary-button">{mine.isPending ? "Checking…" : "Switch off"}</button>
          <button type="button" onClick={() => { setAskPassword(false); setPassword(""); }} className="secondary-button">Keep it on</button>
        </form>
      )}

      {data.canRequireForOrganisation && (
        <div className="flex items-start gap-3 rounded-xl border border-line p-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#e3f5ec] text-[#16815e]"><ShieldCheck size={18} /></span>
          <div className="min-w-0 flex-1">
            <strong className="block text-[13.5px] font-semibold text-ink">Require it for everyone in this business</strong>
            <span className="mt-0.5 block text-[12.5px] leading-5 text-muted">Every member, including support workers in the app, enters an emailed code after their password.</span>
          </div>
          <Switch label="Require two-step sign-in for everyone" on={data.organisationRequires} disabled={business.isPending || (!data.organisationRequires && !data.emailReady)} onChange={(next) => business.mutate(next)} />
        </div>
      )}

      {message && <p role={message.tone === "error" ? "alert" : "status"} className={`m-0 rounded-lg p-3 text-[12.5px] ${message.tone === "error" ? "border border-danger/20 bg-danger/5 text-danger" : "bg-[#e3f5ec] text-[#16815e]"}`}>{message.text}</p>}
    </div>
  );
}
