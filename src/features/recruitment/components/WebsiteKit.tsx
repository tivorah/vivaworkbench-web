import { Check, Code2, Copy, ExternalLink, Globe, Link2, X } from "lucide-react";
import { useState } from "react";
import { isMockMode } from "../../../api";
import { apiBaseUrl } from "../../../liveApi";

type Tab = "link" | "embed" | "api";
const tabs: { id: Tab; label: string; icon: typeof Link2 }[] = [
  { id: "link", label: "Share a link", icon: Link2 },
  { id: "embed", label: "Embed on your site", icon: Globe },
  { id: "api", label: "Build with the API", icon: Code2 },
];

/** A read-only snippet with a copy button that confirms in place. */
function Snippet({ label, value, hint, multiline = false }: { label: string; value: string; hint?: string; multiline?: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } catch { /* clipboard blocked: the text stays selectable */ }
  };
  return (
    <div className="grid gap-1.5">
      <div className="flex items-center justify-between gap-3">
        <strong className="text-[12.5px] font-semibold text-ink">{label}</strong>
        <button type="button" onClick={copy} className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium transition-colors ${copied ? "border-positive/30 bg-positive/10 text-positive" : "border-line bg-white text-copy hover:border-[#c3ccc7]"}`}>
          {copied ? <Check key="done" className="pop-in size-3.5" /> : <Copy className="size-3.5" />}{copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className={`m-0 overflow-x-auto rounded-xl bg-pine-950 px-4 py-3 font-mono text-[12.5px] leading-6 text-[#fff]/90 ${multiline ? "whitespace-pre" : "whitespace-pre-wrap break-all"}`}><code>{value}</code></pre>
      {hint && <p className="m-0 text-[12px] leading-5 text-muted">{hint}</p>}
    </div>
  );
}

/** Everything a provider needs to show their open roles outside VivaWorkbench: a link, an embed, or the public API. */
export function WebsiteKit({ slug, organisation, onClose }: { slug: string; organisation: string; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>("link");
  const app = `${window.location.origin}${window.location.pathname}`;
  const careers = `${app}#/careers/${slug}`;
  const board = `${app}#/jobs`;
  // The embed is served from /embed/, the one address the web server lets other websites show in a frame.
  const embedded = `${window.location.origin}/embed/#/careers/${slug}?embed=1`;
  const api = apiBaseUrl || window.location.origin;
  const embed = `<iframe\n  src="${embedded}"\n  title="Careers at ${organisation.replace(/"/g, "&quot;")}"\n  style="width:100%;min-height:760px;border:0"\n  loading="lazy"></iframe>`;
  const fetchExample = `const response = await fetch("${api}/v1/public/careers/${slug}");\nconst { data } = await response.json();\n// data.organisation.name, data.jobs[] → { id, title, location, employmentType, description, postedAt }`;
  const applyExample = `await fetch("${api}/v1/public/careers/${slug}/jobs/JOB_ID/apply", {\n  method: "POST",\n  headers: { "Content-Type": "application/json" },\n  body: JSON.stringify({ firstName, lastName, email, location, phone, message }),\n});`;

  return (
    <div className="fixed inset-0 z-[110] flex justify-end app-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside className="flex h-full w-full max-w-[640px] flex-col bg-white shadow-2xl" role="dialog" aria-label="Post jobs on your website">
        <header className="flex items-start justify-between gap-4 border-b border-line p-6">
          <div>
            <h2 className="m-0 text-[19px]! font-semibold!">Post jobs on your website</h2>
            <p className="m-0 mt-1 max-w-[46ch] text-[13px] leading-5 text-muted">Roles you publish to “Careers page” appear in all three automatically. Applications land in your recruitment pipeline.</p>
          </div>
          <button className="icon-button" aria-label="Close" onClick={onClose}><X className="size-4" /></button>
        </header>
        <nav className="flex gap-1 border-b border-line px-6 pt-3" aria-label="Ways to publish">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" onClick={() => setTab(id)} aria-current={tab === id} className={`-mb-px inline-flex min-h-10 items-center gap-2 border-0 border-b-2 bg-transparent px-2.5 text-[13px] font-medium transition-colors ${tab === id ? "border-brand-600 text-ink" : "border-transparent text-muted hover:text-ink"}`}><Icon className="size-4" />{label}</button>
          ))}
        </nav>
        <div key={tab} className="stagger grid content-start gap-5 overflow-y-auto p-6">
          {tab === "link" && <>
            <Snippet label="Your careers page" value={careers} hint="Link to it from your website’s menu, email signature or social posts. It only lists your organisation’s roles." />
            <a className="secondary-button w-fit no-underline" href={careers} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4" />Open careers page</a>
            <Snippet label="VivaWorkbench job board" value={board} hint="The shared board where job seekers browse roles from every provider. Tick “VivaWorkbench job board” on a job to list it there." />
            <a className="secondary-button w-fit no-underline" href={board} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4" />Open job board</a>
          </>}
          {tab === "embed" && <>
            <Snippet multiline label="Embed code" value={embed} hint="Paste into any page on your website (WordPress: a Custom HTML block; Squarespace or Wix: an Embed or Code block). The list and application form show inside your page, without the VivaWorkbench header." />
            <div className="overflow-hidden rounded-xl border border-line">
              <p className="m-0 border-b border-line bg-canvas px-4 py-2 text-[12px] font-medium text-muted">Preview</p>
              <iframe src={embedded} title="Careers embed preview" className="block h-[420px] w-full border-0 bg-white" loading="lazy" />
            </div>
          </>}
          {tab === "api" && (isMockMode ? (
            <p className="m-0 rounded-xl border border-line bg-canvas p-4 text-[13px] leading-6 text-copy">The public jobs API is available once your workspace is connected to a live account.</p>
          ) : <>
            <p className="m-0 text-[13px] leading-6 text-copy">For a developer who wants your roles in your own design. These endpoints are public, read your open roles only, and need no key. Applications are limited to five an hour per visitor.</p>
            <Snippet multiline label="List your open roles" value={fetchExample} />
            <Snippet multiline label="Send an application" value={applyExample} hint="firstName, lastName, email and location are required; phone and message are optional. Replace JOB_ID with a role’s id from the list." />
            <Snippet label="Roles feed (JSON)" value={`${api}/v1/public/careers/${slug}`} />
          </>)}
        </div>
      </aside>
    </div>
  );
}
