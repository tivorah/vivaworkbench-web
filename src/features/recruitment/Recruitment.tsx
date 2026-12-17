import { Select } from "../../components/Select";
import { ApplySettingsField } from "./components/ApplySettingsField";
import type { ApplyLevel } from "../../types";
import { AssistedTextarea } from "../../components/AssistedTextarea";
import { BoardSkeleton } from "../../components/Skeleton";
import { PageHeader } from "../../components/PageHeader";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, BriefcaseBusiness, Building2, Calendar, Check, ChevronDown, Info, Mail, MapPin, Megaphone, MoreHorizontal, Plus, Search, Sparkles, UserRoundCheck, UserX, X } from "lucide-react";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { api, ApiError, isMockMode } from "../../api";
import { trashApi } from "../../liveApi";
import type { Candidate, CandidateStage } from "../../types";
import { recruitmentStages as stages } from "../../utils/content";
import { CandidateArchive } from "./components/CandidateArchive";
import { CandidateCard } from "./components/CandidateCard";
import { CandidateEmailModal, emailableStages, skipsEmail } from "./components/CandidateEmailModal";
import type { CandidateEmailStage } from "../../liveApi";
import { Tip } from "../../components/Tip";
import { Dialog, Field, ModalActions } from "./components/FormComponents";
import { channelName, uniqueChannels } from "./channels";
import { JobsScreen } from "./components/JobsScreen";
import { JobAnalysis } from "./components/JobAnalysis";
import { ActiveFilters, applyBoardFilters, FilterMenu, JobStrip, JobSwitcher, useBoardState } from "./components/BoardControls";

/** What each column of the pipeline means, for the tooltip on its heading. */
const stageMeaning: Partial<Record<CandidateStage, string>> = {
  applied: "New applications nobody has looked at yet. Read the resume, then move them to screening or archive them.",
  screening: "You are checking they fit: right to work, NDIS Worker Screening and other checks, references and availability.",
  interview: "An interview is booked or has happened.",
  offer: "You have offered them the job. When they accept, hire them: they join Workforce and start onboarding.",
};

const ndisPositions = {
  "Support delivery": [
    "Disability Support Worker",
    "Senior Support Worker",
    "Community Support Worker",
    "Mental Health Support Worker",
    "Complex Care Support Worker",
    "Youth Support Worker",
    "Personal Care Worker",
    "Supported Independent Living Team Leader",
    "House Supervisor",
    "Service Delivery Manager",
    "Support Coordinator",
    "Specialist Support Coordinator",
    "Psychosocial Recovery Coach",
    "Participant Intake Coordinator",
    "Participant Liaison Officer",
  ],
  "Clinical and allied health": [
    "Registered Nurse",
    "Enrolled Nurse",
    "Clinical Nurse Consultant",
    "Occupational Therapist",
    "Physiotherapist",
    "Speech Pathologist",
    "Psychologist",
    "Positive Behaviour Support Practitioner",
    "Social Worker",
    "Counsellor",
    "Dietitian",
    "Exercise Physiologist",
    "Allied Health Assistant",
  ],
  "Quality and operations": [
    "Chief Executive Officer",
    "Chief Operating Officer",
    "Operations Manager",
    "Regional Manager",
    "Quality and Compliance Manager",
    "Quality Officer",
    "Risk and Incident Manager",
    "Safeguarding Officer",
    "Work Health and Safety Officer",
    "Rostering Coordinator",
    "Workforce Coordinator",
    "After-hours Coordinator",
    "Administration Officer",
    "Receptionist",
  ],
  "People and recruitment": [
    "People and Culture Manager",
    "Human Resources Advisor",
    "Recruitment Manager",
    "Recruitment Coordinator",
    "Talent Acquisition Specialist",
    "Learning and Development Coordinator",
    "Trainer and Assessor",
  ],
  "Finance and corporate": [
    "Chief Financial Officer",
    "Finance Manager",
    "Accountant",
    "Bookkeeper",
    "Payroll Officer",
    "NDIS Billing Officer",
    "Claims Officer",
    "Plan Manager",
    "Accounts Receivable Officer",
    "Accounts Payable Officer",
    "Business Development Manager",
    "Marketing and Communications Coordinator",
  ],
  "Technology and facilities": [
    "IT Manager",
    "IT Support Officer",
    "Systems Administrator",
    "CRM Administrator",
    "Data Analyst",
    "Cyber Security and Privacy Officer",
    "Cleaner",
    "Driver",
    "Maintenance Officer",
    "Other / Custom position",
  ],
};
const recruitmentChannels = ["All", "Careers page", "VivaWorkbench job board", "SEEK", "Indeed", "LinkedIn"];
const candidateChannel = channelName;

export function Recruitment() {
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const [dialog, setDialog] = useState<"job" | "candidate" | null>(null);
  // Where each "included" advertising channel can be seen: this organisation's own careers page, and the shared job board.
  const me = useQuery({ queryKey: ["me"], queryFn: api.me, staleTime: 60_000 });
  const appAddress = `${window.location.origin}${window.location.pathname}`;
  const channelLink: Record<string, string | undefined> = { "Careers page": me.data ? `${appAddress}#/careers/${me.data.organisation.slug}` : undefined, "VivaWorkbench job board": `${appAddress}#/jobs` };
  const [formError, setFormError] = useState("");
  const [pipelineView,setPipelineView]=useState<"active"|"hired"|"archive">("active");
  const [publishChannels,setPublishChannels]=useState<string[]>(["Careers page","VivaWorkbench job board"]);
  const channelBadge: Record<string, string> = { "Careers page": "Included", "VivaWorkbench job board": "Included", Indeed: "Free listing", SEEK: "Needs SEEK set-up" };
  const channelTip: Record<string, string> = {
    "Careers page": "Comes with VivaWorkbench: the job goes live on your careers page as soon as you publish.",
    "VivaWorkbench job board": "Comes with VivaWorkbench: the job goes live on the shared job board as soon as you publish.",
    Indeed: "Listed free on Indeed through VivaWorkbench's job feed. Indeed picks up new and closed jobs a few times a day; applicants apply on your careers page.",
    SEEK: "Posting to SEEK needs a SEEK employer account linked to VivaWorkbench. Until that is set up, the job is saved but not sent to SEEK.",
  };
  const [distributionNotice,setDistributionNotice]=useState("");
  const [advertisingOpen, setAdvertisingOpen] = useState(false);
  const [jobsScreenOpen, setJobsScreenOpen] = useState(false);
  // One job's analysis (live workspaces); back returns to wherever it was opened from.
  const [analysis, setAnalysis] = useState<{ jobId: string; tab?: "overview" | "criteria" } | null>(null);
  const setAnalysisJobId = (jobId: string | null) => setAnalysis(jobId ? { jobId } : null);
  // Which job the board shows, and its filters (remembered on this device).
  const board = useBoardState();
  const [advertisingChannel, setAdvertisingChannel] = useState("All");
  const { data = [], isLoading } = useQuery({ queryKey: ["candidates"], queryFn: api.candidates });
  const { data: jobs = [] } = useQuery({ queryKey: ["jobs"], queryFn: api.jobs });
  const refresh = () => { queryClient.invalidateQueries({ queryKey: ["candidates"] }); queryClient.invalidateQueries({ queryKey: ["jobs"] }); };
  // After a move, offer an email to the person about it (a suggested one, to read and send or skip). Live workspaces only.
  const [emailFor, setEmailFor] = useState<{ candidate: Candidate; stage: CandidateEmailStage } | null>(null);
  const offerEmail = (id: string, stage: string) => {
    const candidate = data.find((item) => item.id === id);
    if (!isMockMode && candidate && (emailableStages as string[]).includes(stage) && !skipsEmail(stage as CandidateEmailStage)) setEmailFor({ candidate, stage: stage as CandidateEmailStage });
  };
  const move = useMutation({ mutationFn: ({ id, stage }: { id: string; stage: CandidateStage }) => api.moveCandidate(id, stage), onSuccess: (_result, { id, stage }) => { offerEmail(id, stage); refresh(); } });
  const createCandidate = useMutation({ mutationFn: api.createCandidate, onSuccess: () => { refresh(); setDialog(null); }, onError: (error) => setFormError(error instanceof ApiError ? error.message : "Unable to add candidate") });
  const createJob = useMutation({ mutationFn: api.createJob, onSuccess: () => { refresh(); setDialog(null); }, onError: (error) => setFormError(error instanceof ApiError ? error.message : "Unable to create job") });
  const convert = useMutation({ mutationFn: api.convertCandidate, onSuccess: (_result, id) => { offerEmail(id, "hired"); refresh(); } });
  // Deleting moves the candidate to Trash for 30 days (live workspaces only).
  const discard = useMutation({
    mutationFn: (candidate: { id: string; firstName: string; lastName: string }) => trashApi.deleteCandidate(candidate.id),
    onSuccess: (_result, candidate) => { refresh(); window.dispatchEvent(new CustomEvent("provider-notice", { detail: `${candidate.firstName} ${candidate.lastName} moved to Trash.` })); },
    onError: (error) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: error instanceof ApiError ? error.message : "They could not be deleted. Try again." })),
  });
  const selectedJob = board.job === "all" || board.job === "none" ? undefined : jobs.find((job) => job.id === board.job);
  const boardJob = board.job !== "all" && board.job !== "none" && !selectedJob && jobs.length ? "all" : board.job;
  const forJob = useMemo(() => data.filter((candidate) => boardJob === "all" || (boardJob === "none" ? !candidate.jobId : candidate.jobId === boardJob)), [data, boardJob]);
  const searched = useMemo(() => forJob.filter((candidate) => `${candidate.firstName} ${candidate.lastName} ${candidate.email} ${candidate.location} ${jobs.find((job) => job.id === candidate.jobId)?.title ?? ""}`.toLowerCase().includes(query.toLowerCase())), [forJob, query, jobs]);
  const visible = useMemo(() => applyBoardFilters(searched, board.filters), [searched, board.filters]);
  const boardChannels = useMemo(() => [...new Set(forJob.map((candidate) => candidateChannel(candidate.source)))].sort(), [forJob]);
  const active = visible.filter((candidate) => !["hired", "rejected", "withdrawn"].includes(candidate.stage));
  const publishedJobs = jobs.filter((job) => job.status === "open");
  const channelsForJob = (job: (typeof jobs)[number]) => job.channels?.length ? uniqueChannels(job.channels) : isMockMode && job.status === "open" ? ["SEEK", "Indeed", "Careers page"] : [];
  const advertisingJobs = publishedJobs.filter((job) => advertisingChannel === "All" || channelsForJob(job).includes(advertisingChannel));
  const applicationsFor = (jobId: string, channel?: string) => data.filter((candidate) => candidate.jobId === jobId && (!channel || channel === "All" || candidateChannel(candidate.source).toLowerCase() === channel.toLowerCase())).length;

  const submitCandidate = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setFormError(""); const values = Object.fromEntries(new FormData(event.currentTarget).entries()); const position = values.position?.toString() ?? ""; const matchedJob = jobs.find((job) => job.id === position); const enteredNotes = values.notes?.toString().trim(); createCandidate.mutate({ jobId: matchedJob?.id, firstName: values.firstName.toString(), lastName: values.lastName.toString(), email: values.email.toString(), phone: values.phone?.toString() || undefined, location: values.location.toString(), score: 0, source: values.source.toString(), notes: [matchedJob ? "" : position ? `Position interest: ${position}` : "", enteredNotes].filter(Boolean).join("\n") || undefined }); };
  const submitJob = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setFormError(""); const values = Object.fromEntries(new FormData(event.currentTarget).entries()); setDistributionNotice(values.status==="open"&&publishChannels.length?`Publishing requested for ${publishChannels.join(", ")}. Applications will arrive in Applied with their source recorded.`:"Position saved as a VivaWorkbench draft."); createJob.mutate({ title: values.title.toString(), location: values.location.toString(), employmentType: values.employmentType.toString(), description: values.description.toString(), status: values.status as "draft" | "open", channels: values.status === "open" ? publishChannels : [], apply: { resume: values.applyResume as ApplyLevel, coverLetter: values.applyCoverLetter as ApplyLevel } }); };

  if (analysis) return <JobAnalysis jobId={analysis.jobId} initialTab={analysis.tab} onBack={() => setAnalysis(null)} />;
  if (jobsScreenOpen) return <JobsScreen jobs={jobs} candidates={data} onBack={() => setJobsScreenOpen(false)} onAnalyse={isMockMode ? undefined : setAnalysisJobId} />;

  return <section className="page w-full max-w-none px-[clamp(12px,1.5vw,24px)] pb-14 pt-8 text-[15px] leading-normal recruitment-page [font-size:12px] [font-size:15px] [line-height:1.5]">
    <PageHeader category="Your team" title="Recruitment" description="Manage open roles, review candidates and move new starters into onboarding."><button className="primary-button" onClick={() => { setFormError(""); setDialog("job"); }}><Plus className="size-4" />New job</button></PageHeader>
    <div className="recruitment-stats mb-5 flex items-center gap-7 border-b border-line pb-4 max-[570px]:gap-4 [&>div]:flex [&>div]:items-baseline [&>div]:gap-2 [&_strong]:text-[20px] [&_strong]:leading-none [&_small]:text-[11px] [&_small]:text-muted">
<div>
<strong>{selectedJob ? forJob.length : jobs.filter((job) => job.status === "open").length}</strong>
<small>{selectedJob ? "Applicants for this job" : "Open positions"}</small>
</div>
<div>
<strong>{forJob.filter((candidate) => !["hired", "rejected", "withdrawn"].includes(candidate.stage)).length}</strong>
<small>Active candidates</small>
</div>
<div>
<strong>{forJob.filter((candidate) => candidate.stage === "interview").length}</strong>
<small>Interview stage</small>
</div>
</div>
    {distributionNotice&&<div className="distribution-notice [margin-bottom:14px] [padding:12px_14px] [border-radius:11px] [color:#247f5f] [background:#e8f7f1] [display:flex] [align-items:center] [gap:10px] [&_span]:[flex:1] [&_strong]:[display:block] [&_small]:[display:block] [&_small]:[margin-top:3px] [&_small]:[font-size:11px] [&_button]:[border:0] [&_button]:[background:transparent] [&_button]:[color:inherit]">
<Check/>
<span>
<strong>Job distribution updated</strong>
<small>{distributionNotice}</small>
</span>
<button onClick={()=>setDistributionNotice("")}>
<X/>
</button>
</div>}
    <article className="job-distribution mb-3 rounded-lg border border-line bg-white">
<div className="distribution-heading flex items-center justify-between gap-4 px-3 py-2.5 [&_strong]:block [&_strong]:text-[12px] [&_small]:mt-0.5 [&_small]:block [&_small]:text-[11px] [&_small]:text-muted">
<div>
<strong>Job advertising</strong>
<small>VivaWorkbench distributes ads for your organisation and receives applications into this pipeline.</small>
</div>
<div className="flex items-center gap-3">
<button onClick={() => setJobsScreenOpen(true)} className="border-0 bg-transparent p-0 text-[11px] font-bold text-[#5e5f5c] hover:text-ink">View all jobs</button>{channelLink["Careers page"] && <a href={channelLink["Careers page"]} target="_blank" rel="noopener noreferrer" className="text-[11px] font-bold text-[#5e5f5c] no-underline hover:text-ink">Careers page ↗</a>}<a href={channelLink["VivaWorkbench job board"]} target="_blank" rel="noopener noreferrer" className="text-[11px] font-bold text-[#5e5f5c] no-underline hover:text-ink">Job board ↗</a>
<button onClick={()=>setDialog("job")} className="border-0 bg-transparent p-0 text-[11px] font-bold text-ink hover:text-ink">Create and publish</button>
<button onClick={() => setAdvertisingOpen((open) => !open)} className="flex items-center gap-1 border-0 bg-transparent p-0 text-[11px] font-semibold text-muted hover:text-ink">{advertisingOpen ? "Hide channels" : "View channels"}<ChevronDown className={`size-3 transition ${advertisingOpen ? "rotate-180" : ""}`} /></button>
</div>
</div>
{advertisingOpen && (
<div className="border-t border-line px-3 pb-3 pt-2.5">
<div className="mb-2.5 flex gap-1 overflow-x-auto rounded-lg bg-[#edfbf7] p-1">
{recruitmentChannels.map((channel) => {
  const channelJobs = channel === "All" ? publishedJobs : publishedJobs.filter((job) => channelsForJob(job).includes(channel));
  const applicationCount = channelJobs.reduce((total, job) => total + applicationsFor(job.id, channel), 0);
  return <Tip key={channel} text={`${channelJobs.length} ${channelJobs.length === 1 ? "job is" : "jobs are"} advertised ${channel === "All" ? "across all your channels" : `on ${channel}`}, with ${applicationCount} ${applicationCount === 1 ? "application" : "applications"} from ${channel === "All" ? "them" : "there"}.`} side="bottom"><button onClick={() => setAdvertisingChannel(channel)} className={`flex min-w-max items-center gap-2 rounded-md border-0 px-3 py-2 text-[11px] font-bold ${advertisingChannel === channel ? "bg-white text-ink shadow-sm" : "bg-transparent text-muted"}`}>{channel}<span className="rounded bg-black/5 px-1.5 py-0.5 text-[11px]">{channelJobs.length} jobs · {applicationCount}</span></button></Tip>;
})}
</div>
<div className="divide-y divide-line rounded-lg border border-line bg-white">
{advertisingJobs.length ? advertisingJobs.map((job) => <button key={job.id} onClick={() => isMockMode ? setJobsScreenOpen(true) : setAnalysisJobId(job.id)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-0 bg-white px-3 py-2.5 text-left hover:bg-[#f4f6f5]"><span><strong className="block text-[11px]">{job.title}</strong><small className="mt-0.5 block text-[11px] text-muted">{job.location} · {channelsForJob(job).join(" · ")}</small></span><span className="text-right"><b className="block text-[13px] text-ink">{applicationsFor(job.id, advertisingChannel)}</b><small className="text-[11px] text-muted">applications</small></span></button>) : <div className="px-3 py-6 text-center text-[11px] text-muted">No active jobs on this channel.</div>}
</div>
</div>
)}
</article>
    <JobSwitcher jobs={jobs} candidates={data} value={boardJob} onChange={board.setJob} />
    {selectedJob && <JobStrip job={selectedJob} applicants={forJob.filter((candidate) => !["hired", "rejected", "withdrawn"].includes(candidate.stage)).length} onAnalyse={isMockMode ? undefined : () => setAnalysis({ jobId: selectedJob.id })} onCriteria={isMockMode ? undefined : () => setAnalysis({ jobId: selectedJob.id, tab: "criteria" })} />}
    <div className="board-tools mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-white p-2.5 shadow-sm">
<div className="pipeline-tabs flex shrink-0 gap-1 rounded-lg bg-[#edfbf7] p-1 [&_button]:flex [&_button]:items-center [&_button]:gap-2 [&_button]:rounded-md [&_button]:border-0 [&_button]:px-3 [&_button]:py-2 [&_button]:text-[12px] [&_button]:font-bold [&_button]:text-[#7d7e7b] [&_button.active]:bg-white [&_button.active]:text-ink [&_button.active]:shadow-sm [&_em]:rounded-md [&_em]:bg-black/5 [&_em]:px-1.5 [&_em]:py-0.5 [&_em]:text-[11px] [&_em]:font-bold [&_em]:not-italic [&_button.active_em]:bg-[#eceeed]">
<Tip title="Active pipeline" text="Everyone still being considered, from new applications to offers. Drag a card to move it along." side="bottom"><button className={pipelineView==="active"?"active":""} onClick={()=>setPipelineView("active")}>Active pipeline <em>{active.length}</em>
</button></Tip>
<Tip title="Hired" text="People you hired. They are on Workforce as new team members, starting with onboarding." side="bottom"><button className={pipelineView==="hired"?"active":""} onClick={()=>setPipelineView("hired")}>Hired <em>{forJob.filter((candidate)=>candidate.stage==="hired").length}</em>
</button></Tip>
<Tip title="Archive" text="Applications that were not successful, or that the person withdrew. Kept with their resume, and they can be brought back." side="bottom"><button className={pipelineView==="archive"?"active":""} onClick={()=>setPipelineView("archive")}>Archive <em>{forJob.filter((candidate)=>["rejected","withdrawn"].includes(candidate.stage)).length}</em>
</button></Tip>
</div>
<label className="flex h-10 min-w-[240px] flex-1 items-center gap-2 rounded-lg border border-line bg-white px-3 text-muted focus-within:border-[#cfd6d2] focus-within:ring-3 focus-within:ring-[#eceeed]">
<Search className="size-4 shrink-0" />
<input className="min-w-0 flex-1 border-0 bg-transparent text-[12px] text-ink outline-none" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={selectedJob ? `Search applicants for ${selectedJob.title}…` : "Search candidates, jobs or suburbs…"} />
</label>
<FilterMenu filters={board.filters} onChange={board.setFilters} channels={boardChannels} />
</div>
    <ActiveFilters filters={board.filters} onChange={board.setFilters} shown={visible.length} total={searched.length} />
    {/* A business with no jobs and no candidates yet: say what to do first instead of four empty columns. */}
    {!isLoading && !jobs.length && !data.length && (
      <div className="mb-4 flex flex-wrap items-center gap-4 rounded-2xl border border-dashed border-[#cfd6d2] bg-[#fbfcfb] p-5">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-ink shadow-sm" aria-hidden><BriefcaseBusiness className="size-5" /></span>
        <span className="min-w-0 flex-1"><strong className="block text-[15px] font-semibold text-ink">No jobs or candidates yet</strong><span className="block text-[13px] leading-5 text-muted">Post your first job and applications land in this pipeline, or add someone you have already met.</span></span>
        <span className="flex flex-wrap gap-2">
          <button className="secondary-button" onClick={() => { setFormError(""); setDialog("candidate"); }}>Add candidate</button>
          <button className="primary-button" onClick={() => { setFormError(""); setDialog("job"); }}><Plus className="size-4" />Post your first job</button>
        </span>
      </div>
    )}
    {isLoading ? <BoardSkeleton label="Loading your talent pipeline" /> : pipelineView==="active"?<div className="kanban-board [display:grid] [grid-template-columns:repeat(4,minmax(220px,1fr))] [gap:13px] [align-items:start] [overflow-x:auto] [padding-bottom:10px] max-[1100px]:[grid-template-columns:repeat(4,260px)] max-[570px]:[grid-template-columns:repeat(4,250px)]">{stages.map((stage) => <section className="kanban-column [&_header_button]:[border:0] [&_header_button]:[background:transparent] [&_header_button]:[cursor:pointer] [&_header_button]:[color:#b2b3af] [min-height:420px] [height:max(420px,calc(100dvh-230px))] [display:flex] [flex-direction:column] [&_header]:[flex-shrink:0] [padding:12px] [border:1px_solid_#feead9] [border-radius:14px] [background:#f4f5f3] [&_header]:[height:32px] [&_header]:[display:flex] [&_header]:[align-items:center] [&_header]:[gap:7px] [&_header]:[padding:0_3px_10px] [&_header_h2]:[margin:0] [&_header_h2]:[font:700_11px_var(--font-sans)] [&_header_em]:[background:#eceeed] [&_header_em]:[border-radius:6px] [&_header_em]:[padding:3px_6px] [&_header_em]:[color:#80817e] [&_header_em]:[font-size:11px] [&_header_em]:[font-style:normal] [&_header_button]:[margin-left:auto] [&_header_h2]:[font-size:13px] [&_header_em]:[font-size:13px]" key={stage.id} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { const id = event.dataTransfer.getData("candidate-id"); if (id) move.mutate({ id, stage: stage.id }); }}>
<header>
<span className={`stage-dot [width:7px] [height:7px] [border-radius:50%] [background:var(--color-brand-600)] [&.amber]:[background:#e69a42] [&.violet]:[background:var(--color-brand-400)] [&.green]:[background:#2da57d] ${stage.colour}`} />
<Tip title={stage.label} text={stageMeaning[stage.id] ?? ""} focusable side="bottom"><h2>{stage.label}</h2></Tip>
<Tip text={`${active.filter((candidate) => candidate.stage === stage.id).length} ${active.filter((candidate) => candidate.stage === stage.id).length === 1 ? "person is" : "people are"} at ${stage.label.toLowerCase()}${query ? " that match your search" : ""}.`} focusable side="bottom"><em>{active.filter((candidate) => candidate.stage === stage.id).length}</em></Tip>
<button aria-label={`More ${stage.label} options`}>
<MoreHorizontal size={18} />
</button>
</header>
<div className="candidate-list [display:grid] [gap:9px] [align-content:start] [flex:1] [min-height:0] [overflow-y:auto] [overscroll-behavior:contain] [margin:0_-6px] [padding:2px_6px_6px] [scrollbar-width:thin]">{active.filter((candidate) => candidate.stage === stage.id).map((candidate) => <CandidateCard key={candidate.id} candidate={candidate} jobTitle={jobs.find((job) => job.id === candidate.jobId)?.title} showJob={boardJob === "all"} onOpenJob={candidate.jobId && !isMockMode ? () => board.setJob(candidate.jobId!) : undefined} onHire={() => convert.mutate(candidate.id)} onRemove={()=>move.mutate({id:candidate.id,stage:"rejected"})} onDelete={isMockMode ? undefined : () => discard.mutate(candidate)} onStage={(stage)=>move.mutate({id:candidate.id,stage})} />)}</div>
<button className="add-candidate [flex-shrink:0] [width:100%] [border:0] [background:transparent] [color:#91928e] [display:flex] [justify-content:center] [align-items:center] [gap:5px] [padding:14px_5px_4px] [font-size:11px] [cursor:pointer] [font-size:13px]" onClick={() => { setFormError(""); setDialog("candidate"); }}>
<Plus size={15} /> Add candidate</button>
</section>)}</div>:<CandidateArchive candidates={visible.filter((candidate)=>pipelineView==="hired"?candidate.stage==="hired":["rejected","withdrawn"].includes(candidate.stage))} jobs={jobs} onDelete={isMockMode ? undefined : (candidate) => discard.mutate(candidate)}/>}
    {emailFor && <CandidateEmailModal candidate={emailFor.candidate} stage={emailFor.stage} onClose={() => setEmailFor(null)} />}
    {dialog === "candidate" && <Dialog title="Add candidate" subtitle="Add a person to your recruitment pipeline." onClose={() => setDialog(null)}>
<form className="modal-form [display:grid] [gap:15px] [&_label]:[display:grid] [&_label]:[gap:7px] [&_label]:[color:#5f605c] [&_label]:[font-size:11px] [&_label]:[font-weight:700] [&_input]:[width:100%] [&_input]:[border:1px_solid_#e2e7e4] [&_input]:[border-radius:10px] [&_input]:[padding:11px_12px] [&_input]:[background:white] [&_input]:[color:var(--ink)] [&_input]:[outline:0] [&_input]:[font-size:12px] [&_input]:[font-weight:400] [&_input]:[transition:border_.15s,box-shadow_.15s] [&_select]:[width:100%] [&_select]:[border:1px_solid_#e2e7e4] [&_select]:[border-radius:10px] [&_select]:[padding:11px_12px] [&_select]:[background:white] [&_select]:[color:var(--ink)] [&_select]:[outline:0] [&_select]:[font-size:12px] [&_select]:[font-weight:400] [&_select]:[transition:border_.15s,box-shadow_.15s] [&_textarea]:[width:100%] [&_textarea]:[border:1px_solid_#e2e7e4] [&_textarea]:[border-radius:10px] [&_textarea]:[padding:11px_12px] [&_textarea]:[background:white] [&_textarea]:[color:var(--ink)] [&_textarea]:[outline:0] [&_textarea]:[font-size:12px] [&_textarea]:[font-weight:400] [&_textarea]:[transition:border_.15s,box-shadow_.15s] [&_input:focus]:[border-color:#cfd6d2] [&_input:focus]:[box-shadow:0_0_0_3px_rgba(98,86,232,.1)] [&_select:focus]:[border-color:#cfd6d2] [&_select:focus]:[box-shadow:0_0_0_3px_rgba(98,86,232,.1)] [&_textarea:focus]:[border-color:#cfd6d2] [&_textarea:focus]:[box-shadow:0_0_0_3px_rgba(98,86,232,.1)] [&_textarea]:[resize:vertical] [&_textarea]:[font-family:inherit]" onSubmit={submitCandidate}>
<div className="form-row [display:grid] [grid-template-columns:1fr_1fr] [gap:12px]">
<Field label="First name" name="firstName" required />
<Field label="Last name" name="lastName" required />
</div>
<Field label="Email" name="email" type="email" required />
<div className="form-row [display:grid] [grid-template-columns:1fr_1fr] [gap:12px]">
<Field label="Phone" name="phone" />
<Field label="Location" name="location" required />
</div>
<label>Position<Select name="position" defaultValue={selectedJob?.id ?? ""} searchable searchPlaceholder="Search positions…" options={[{ value: "", label: "No position selected" }, ...jobs.map((job) => ({ value: job.id, label: job.title, group: "Current open positions" })), ...Object.entries(ndisPositions).flatMap(([group, positions]) => positions.map((position) => ({ value: position, label: position, group })))]} />
</label>
<label>Source<Select name="source" defaultValue="direct" options={[["direct", "Direct application"], ["referral", "Employee referral"], ["seek", "SEEK"], ["indeed", "Indeed"], ["careers", "Careers page"], ["linkedin", "LinkedIn"]].map(([value, label]) => ({ value, label }))} />
</label>
<label>Notes<AssistedTextarea kind="general" name="notes" rows={3} placeholder="Relevant experience or initial observations" />
</label>{formError && <div className="form-error [padding:10px_12px] [border-radius:9px] [color:#a93c51] [background:#fff0f2] [font-size:11px] [line-height:1.4]">{formError}</div>}<ModalActions busy={createCandidate.isPending} label="Add candidate" onCancel={() => setDialog(null)} />
</form>
</Dialog>}
    {dialog === "job" && <Dialog title="Create and advertise a position" subtitle="Create the role once, then distribute it under your organisation’s employer identity." onClose={() => setDialog(null)}>
<form className="modal-form [display:grid] [gap:15px] [&_label]:[display:grid] [&_label]:[gap:7px] [&_label]:[color:#5f605c] [&_label]:[font-size:11px] [&_label]:[font-weight:700] [&_input]:[width:100%] [&_input]:[border:1px_solid_#e2e7e4] [&_input]:[border-radius:10px] [&_input]:[padding:11px_12px] [&_input]:[background:white] [&_input]:[color:var(--ink)] [&_input]:[outline:0] [&_input]:[font-size:12px] [&_input]:[font-weight:400] [&_input]:[transition:border_.15s,box-shadow_.15s] [&_select]:[width:100%] [&_select]:[border:1px_solid_#e2e7e4] [&_select]:[border-radius:10px] [&_select]:[padding:11px_12px] [&_select]:[background:white] [&_select]:[color:var(--ink)] [&_select]:[outline:0] [&_select]:[font-size:12px] [&_select]:[font-weight:400] [&_select]:[transition:border_.15s,box-shadow_.15s] [&_textarea]:[width:100%] [&_textarea]:[border:1px_solid_#e2e7e4] [&_textarea]:[border-radius:10px] [&_textarea]:[padding:11px_12px] [&_textarea]:[background:white] [&_textarea]:[color:var(--ink)] [&_textarea]:[outline:0] [&_textarea]:[font-size:12px] [&_textarea]:[font-weight:400] [&_textarea]:[transition:border_.15s,box-shadow_.15s] [&_input:focus]:[border-color:#cfd6d2] [&_input:focus]:[box-shadow:0_0_0_3px_rgba(98,86,232,.1)] [&_select:focus]:[border-color:#cfd6d2] [&_select:focus]:[box-shadow:0_0_0_3px_rgba(98,86,232,.1)] [&_textarea:focus]:[border-color:#cfd6d2] [&_textarea:focus]:[box-shadow:0_0_0_3px_rgba(98,86,232,.1)] [&_textarea]:[resize:vertical] [&_textarea]:[font-family:inherit]" onSubmit={submitJob}>
<label>Position
<Select name="title" defaultValue="Disability Support Worker" required searchable searchPlaceholder="Search positions…" options={Object.entries(ndisPositions).flatMap(([group, positions]) => positions.map((position) => ({ value: position, label: position, group })))} />
</label>
<div className="form-row [display:grid] [grid-template-columns:1fr_1fr] [gap:12px]">
<Field label="Location" name="location" required placeholder="Parramatta, NSW" />
<label>Employment type<Select name="employmentType" defaultValue="casual" options={[["casual", "Casual"], ["part-time", "Part-time"], ["full-time", "Full-time"], ["contract", "Contract"]].map(([value, label]) => ({ value, label }))} />
</label>
</div>
<label>Description<AssistedTextarea kind="job" name="description" rows={5} required minLength={10} placeholder="Describe the role, responsibilities and ideal candidate…" />
</label>
<div className="publishing-options [display:grid] [gap:7px] [padding:13px] [border:1px_solid_var(--border)] [border-radius:10px] [background:#f5f8f6] [&>strong]:[display:block] [&>small]:[display:block] [&>strong]:[font-size:11px] [&>small]:[color:#6b7483] [&>small]:[font-size:11px] [&>small]:[line-height:1.45] [&_label]:[padding:9px] [&_label]:[border-radius:8px] [&_label]:[background:white] [&_label]:[display:grid] [&_label]:[grid-template-columns:18px_1fr_auto] [&_label]:[align-items:center] [&_label]:[gap:8px] [&_label]:[text-transform:none] [&_label]:[letter-spacing:0] [&_input]:[accent-color:#f78f4a] [&_span]:[font-size:11px] [&_span]:[font-weight:700] [&_em]:[color:#9a9b98] [&_em]:[font-size:11px] [&_em]:[font-style:normal]">
<strong>Advertise on</strong>
<small>The provider remains the named employer. VivaWorkbench is the recruitment software and distribution partner.</small>{["Careers page","VivaWorkbench job board","SEEK","Indeed"].map((channel)=>
<label key={channel}>
<input type="checkbox" checked={publishChannels.includes(channel)} onChange={()=>setPublishChannels((current)=>current.includes(channel)?current.filter((item)=>item!==channel):[...current,channel])}/>
<span>{channel}{channelLink[channel] && <a href={channelLink[channel]} target="_blank" rel="noopener noreferrer" onClick={(event)=>event.stopPropagation()} className="ml-2 text-[11.5px] font-medium text-ink underline-offset-2 hover:underline">Open page ↗</a>}</span>
<Tip text={channelTip[channel] ?? ""} focusable><em>{channelBadge[channel]}</em></Tip>
</label>)}</div>
<ApplySettingsField /><label>Status<Select name="status" defaultValue="open" options={[{ value: "open", label: "Publish selected channels", detail: "Goes live on the channels ticked above" }, { value: "draft", label: "Save as draft", detail: "Not visible to candidates yet" }]} />
</label>{formError && <div className="form-error [padding:10px_12px] [border-radius:9px] [color:#a93c51] [background:#fff0f2] [font-size:11px] [line-height:1.4]">{formError}</div>}<ModalActions busy={createJob.isPending} label="Create and publish" onCancel={() => setDialog(null)} />
</form>
</Dialog>}
  </section>;
}
