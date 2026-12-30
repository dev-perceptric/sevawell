/**
 * The app's screens, without any state of their own. The app fills them with a real
 * session. The home page plays the same screens, so what visitors see is the product.
 */
import { ClipboardCheck, Copy, FileText, House, ListChecks, Pause, Pencil, Play, Plus, RefreshCw, Square, Stethoscope, Trash2, TrendingUp } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Empty } from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { cn } from 'cn';
import type { Turn } from './api';
import { NoteView, settled } from './note';

export type Note = { text: string; from: string; checked: boolean; example?: boolean };
export type Entry = { id: string; title: string; about: string };

export const FORMATS: Record<string, { name: string; icon: typeof FileText }> = {
  'soap-note': { name: 'Visit note', icon: Stethoscope },
  'initial-assessment': { name: 'Initial assessment', icon: ListChecks },
  'progress-note': { name: 'Progress note', icon: TrendingUp },
  'referral-letter': { name: 'Referral letter', icon: FileText },
  'patient-instructions': { name: 'Patient instructions', icon: House },
  'slp-session-note': { name: 'Speech therapy session', icon: FileText },
  'slp-evaluation': { name: 'Speech therapy evaluation', icon: ListChecks },
  'slp-progress-report': { name: 'Speech therapy progress', icon: TrendingUp },
  'home-practice': { name: 'Speech home practice', icon: House },
};
export const formatName = (id: string) => FORMATS[id]?.name ?? 'Note';
const ROLES = ['Clinician', 'Patient', 'Parent or carer', 'Partner', 'Teacher', 'Other'];

const initials = (name: string) =>
  (/^Speaker (.)$/.exec(name)?.[1] ?? name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('')).toUpperCase();
const TONES = [
  'bg-speaker-1 text-speaker-1-foreground', 'bg-speaker-2 text-speaker-2-foreground',
  'bg-speaker-3 text-speaker-3-foreground', 'bg-speaker-4 text-speaker-4-foreground',
];

export function Face({ name, tone, className }: { name: string; tone: number; className?: string }) {
  return <Avatar aria-hidden="true" className={cn('size-8.5', className)}>
    <AvatarFallback className={cn('font-display text-[.8rem] font-semibold', TONES[tone % 4])}>{initials(name)}</AvatarFallback></Avatar>;
}

/** Something to know, which is not an alarm. */
export function Tell({ children }: { children: ReactNode }) {
  return <Alert variant="warm" role="note"><AlertDescription>{children}</AlertDescription></Alert>;
}
export function Problem({ children }: { children: ReactNode }) {
  return <Alert variant="destructive"><AlertDescription>{children}</AlertDescription></Alert>;
}
export function Busy({ children }: { children: ReactNode }) {
  return <p role="status" className="flex items-center gap-3 text-muted-foreground"><Spinner role="presentation" aria-label={undefined} className="size-5 text-success" />{children}</p>;
}
const Dot = () => <i className="inline-block size-2.25 animate-pulse rounded-full bg-[#e2573d]" />;

export function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}

type SidebarProps = {
  own: Entry[]; samples: Entry[]; active?: string; recording?: boolean; status?: ReactNode;
  onNew?: () => void; onOpen?: (id: string) => void;
};

/** Down the side on a wide window, across the top on a narrow one. */
export function Sidebar({ own, samples, active, recording, status, onNew, onOpen }: SidebarProps) {
  const group = (name: string, entries: Entry[]) => <>
    <h2 className="mt-3.5 mb-1.5 hidden px-2.5 font-sans text-xs font-medium tracking-normal text-muted-foreground first:mt-0 wide:block">{name}</h2>
    <ul className="flex gap-1.5 wide:grid wide:gap-0.5">{entries.map((s) => <li key={s.id}>
      <Button variant="ghost" aria-current={s.id === active || undefined} onClick={() => onOpen?.(s.id)}
        className="h-auto w-full flex-col items-start gap-0 bg-card/50 px-3 py-2 font-sans text-[.97rem] hover:bg-card/70 aria-[current]:bg-card aria-[current]:shadow-sm wide:bg-transparent wide:px-2.5 wide:hover:bg-card/60">
        {s.title}<span className="hidden text-left text-xs font-normal whitespace-normal text-muted-foreground wide:block">{s.about}</span></Button></li>)}</ul></>;
  return (
    <header data-part="side" className="grid grid-cols-[1fr_auto] items-center gap-3 border-b border-sidebar-border bg-sidebar px-4.5 py-3 wide:flex wide:flex-col wide:items-stretch wide:gap-4.5 wide:overflow-y-auto wide:border-r wide:border-b-0 wide:px-3.5 wide:pt-5 wide:pb-4">
      <a className="brand wide:px-2" href="/"><img src="/icon.svg" alt="" />Sevawell</a>
      <Button data-act="new" aria-current={!active || undefined} onClick={onNew}>
        {recording ? <><Dot />Recording</> : <><Plus aria-hidden="true" />New session</>}</Button>
      <nav aria-label="Sessions" className="col-span-full flex gap-1.5 overflow-x-auto [scrollbar-width:none] wide:block wide:overflow-visible">
        {own.length > 0 && group('Your sessions', own)}
        {group('Sample sessions', samples)}
      </nav>
      <p data-part="foot" className="col-span-full text-xs text-muted-foreground wide:mt-auto wide:px-2.5 wide:pt-3">{status}</p>
    </header>
  );
}
export function AiStatus({ children }: { children: string }) {
  return <><b className="mr-1.5 font-semibold text-foreground wide:block">{children}<span className="wide:hidden">.</span></b>Demonstration. Fictional sessions only.</>;
}

type LiveProps = { paused?: boolean; seconds: number; level: number[]; onFinish?: () => void; onPause?: () => void };

export function LiveRecording({ paused = false, seconds, level, onFinish, onPause }: LiveProps) {
  return (
    <div data-part="live" className="grid w-full justify-items-center gap-5 rounded-2xl bg-primary px-6 py-[clamp(30px,5cqi,64px)] text-center text-primary-foreground">
      <p role="status" className="flex items-center gap-2.5"><Dot />{paused ? 'Paused' : 'Recording'}</p>
      <p data-part="time" className="font-display text-[4.6rem]/none font-medium tracking-[-.03em] tabular-nums">{clock(seconds)}</p>
      <div aria-hidden="true" className="flex h-21 w-full items-center justify-center gap-1 overflow-hidden">
        {level.map((v, i) => <i key={i} className="w-1.25 flex-none rounded-full bg-brand transition-[height] duration-100 ease-linear" style={{ height: `${Math.max(5, Math.min(100, v * 190))}%` }} />)}
      </div>
      <div className="flex flex-wrap justify-center gap-2.5">
        <Button variant="brand" data-act="finish" onClick={onFinish}><Square fill="currentColor" aria-hidden="true" />Finish recording</Button>
        <Button variant="outline" className="border-primary-foreground/35 bg-transparent hover:bg-primary-foreground/10 hover:text-primary-foreground" onClick={onPause}>
          {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}{paused ? 'Resume' : 'Pause'}</Button>
      </div>
    </div>
  );
}

type HeardProps = {
  title: string; about: string; sample: boolean; editable: boolean;
  turns: Turn[]; names: Record<string, string>; ownNotes?: string;
  onTurn?: (index: number, text: string) => void; onName?: (speaker: string, name: string) => void;
  onOwnNotes?: (text: string) => void; onDelete?: () => void;
};

/** The left half: who spoke and what was said. */
export function Heard({ title, about, sample, editable, turns, names, ownNotes = '', onTurn, onName, onOwnNotes, onDelete }: HeardProps) {
  const speakers = [...new Set(turns.map((t) => t.speaker))].filter(Boolean);
  const nameOf = (s: string) => names[s] || `Speaker ${s}`;
  return (
    <section data-part="heard" aria-label="Transcript" className="grid content-start gap-6 px-[clamp(18px,2.6cqi,40px)] pt-7 pb-12 pair:overflow-y-auto">
      <div>
        <h1 className="text-[1.95rem]">{title}</h1><p className="mt-0.5 text-muted-foreground">{about}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">{sample && <Badge variant="secondary">Fictional session</Badge>}
          {onDelete && <Button variant="secondary" size="sm" onClick={onDelete}><Trash2 aria-hidden="true" />Delete session</Button>}</div>
      </div>
      <a data-part="jump" className="font-semibold text-success underline underline-offset-4 pair:hidden" href="#note">Go to the note</a>
      {!sample && speakers.length > 0 && <fieldset data-part="who" className="grid gap-2.5 rounded-xl bg-muted p-4.5">
        <legend className="float-left font-semibold">Who is speaking?</legend>
        {speakers.map((s, i) => <Label key={s} className="grid grid-cols-[34px_5.6em_minmax(0,1fr)] gap-2.5 font-normal"><Face name={nameOf(s)} tone={i} /><span>{/^[A-Z]$/.test(s) ? `Speaker ${s}` : s}</span>
          <Input list="roles" value={names[s] ?? ''} placeholder="Name or role" onChange={(e) => onName?.(s, e.target.value)} /></Label>)}
        <datalist id="roles">{ROLES.map((r) => <option key={r} value={r} />)}</datalist></fieldset>}
      <div className="grid gap-4.5">
        {turns.map((t, i) => <label key={i} data-part="turn" className={cn('grid gap-x-3', t.speaker && 'grid-cols-[34px_minmax(0,1fr)]')}>
          {t.speaker ? <><Face name={nameOf(t.speaker)} tone={speakers.indexOf(t.speaker)} className="row-span-2" /><b className="text-[.88rem]/[1.4] font-semibold">{nameOf(t.speaker)}</b></> : <b className="sr-only">Transcript</b>}
          <span className="grow-text -ml-2.5" data-text={t.text}>
            <textarea rows={1} value={t.text} readOnly={!editable} onChange={(e) => onTurn?.(i, e.target.value)}
              className="resize-none overflow-hidden rounded-md bg-transparent outline-none not-read-only:hover:border-input not-read-only:hover:bg-card focus-visible:ring-[3px] focus-visible:ring-ring not-read-only:focus:bg-card" />
          </span></label>)}
      </div>
      {editable && <Label className="grid gap-2 leading-normal font-semibold">Your own notes, if you made any
        <Textarea rows={3} value={ownNotes} placeholder="Scores, observations, anything not said aloud" className="min-h-24 font-normal" onChange={(e) => onOwnNotes?.(e.target.value)} /></Label>}
    </section>
  );
}

type PaperProps = {
  formats: string[]; format: string; notice: string; note?: Note; stale?: boolean;
  /** The text so far, while a note is being written. */
  draft?: string; error?: string; example?: ReactNode; empty: ReactNode; editing?: boolean; copied?: string; canWrite?: boolean; busy?: boolean;
  onFormat?: (id: string) => void; onStop?: () => void; onText?: (text: string) => void; onChecked?: (checked: boolean) => void;
  onCopy?: () => void; onEditing?: () => void; onWrite?: () => void;
};

/** The right half: the note, and what the clinician does with it. */
export function Paper(p: PaperProps) {
  const { note } = p;
  const writing = p.draft !== undefined;
  const tabs = useRef<HTMLDivElement>(null);
  // Brings the chosen format into view without moving the page.
  useEffect(() => {
    const row = tabs.current!;
    const tab = row.querySelector<HTMLElement>('[data-state=active]');
    if (tab) row.scrollLeft = tab.offsetLeft - row.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2;
  }, [p.format]);
  return (
    <section data-part="paper" id="note" aria-label="Note" className="mx-3 mb-4 overflow-clip rounded-2xl border bg-card shadow-panel pair:my-3.5 pair:mr-3.5 pair:ml-0">
      <Tabs value={p.format} onValueChange={p.onFormat} className="h-full gap-0">
        <TabsList ref={tabs} aria-label="Note format" data-part="tabs" className="h-auto! w-full flex-none justify-start gap-px overflow-x-auto rounded-none border-b bg-transparent p-2.5 [scrollbar-width:none]">
          {p.formats.map((id) => { const Icon = FORMATS[id]?.icon ?? FileText; return (
            <TabsTrigger key={id} value={id} data-act={id} className="h-10 flex-none px-2.5 text-muted-foreground hover:bg-muted data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              <Icon aria-hidden="true" className="hidden roomy:block" />{formatName(id)}</TabsTrigger>); })}
        </TabsList>
        <TabsContent value={p.format} className="flex min-h-0 flex-col focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset">
          <div data-part="sheet" className="flex flex-1 flex-col gap-3.5 px-[clamp(20px,2.6cqi,40px)] pt-5.5 pb-9 *:flex-none pair:overflow-y-auto">
            {writing ? <>
              <Busy>{p.draft ? 'Writing the note' : 'Reading the session'}</Busy>
              <div><NoteView markdown={settled(p.draft!)} /></div>
              <Button variant="outline" className="self-start" onClick={p.onStop}>Stop</Button>
            </> : <>
              {p.error && <Problem>{p.error}</Problem>}
              {note ? <>
                {note.example && <Tell>{p.example}</Tell>}
                {p.stale && <Tell>The transcript has changed since this was written.</Tell>}
                {(note.checked || !note.example) && <Badge variant={note.checked ? 'success' : 'warning'} className="shrink self-start">{note.checked ? 'Checked by you' : p.notice}</Badge>}
                {p.editing
                  ? <Textarea aria-label="Edit the note" autoFocus value={note.text} className="min-h-[60vh] flex-1! resize-none pair:min-h-85" onChange={(e) => p.onText?.(e.target.value)} />
                  : <div data-part="note"><NoteView markdown={note.text} /></div>}
              </> : <Empty className="flex-1! gap-5 text-muted-foreground"><div className="grid max-w-[25em] justify-items-center gap-5">{p.empty}</div></Empty>}
            </>}
          </div>
          {note && !writing && <div data-part="actions" className="grid flex-none gap-2.5 border-t px-[clamp(20px,2.6cqi,40px)] pt-3.5 pb-4">
            <Label data-act="check" className="cursor-pointer gap-3 text-base leading-snug font-normal"><Checkbox checked={note.checked} onCheckedChange={(on) => p.onChecked?.(on === true)} />I have checked this against the session</Label>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button data-act="copy" onClick={p.onCopy}><Copy aria-hidden="true" />Copy note</Button>
              <Button variant="outline" onClick={p.onEditing}><Pencil aria-hidden="true" />{p.editing ? 'Done editing' : 'Edit'}</Button>
              {p.canWrite && <Button variant="outline" disabled={p.busy} onClick={p.onWrite}><RefreshCw aria-hidden="true" />Write again</Button>}
              <p role="status" className="inline-flex items-center gap-1.5 text-sm font-semibold text-success">{p.copied && <><ClipboardCheck size={17} aria-hidden="true" />{p.copied}</>}</p>
            </div>
          </div>}
        </TabsContent>
      </Tabs>
    </section>
  );
}

/** The window: the sidebar, and whatever is open beside it. */
export function Shell({ side, main, className, ...rest }: { side: ReactNode; main: ReactNode; className?: string } & Omit<React.ComponentProps<'div'>, 'children'>) {
  return (
    <div className={cn('@container/sw bg-background text-base', className)} {...rest}>
      <div data-part="shell" className="grid grid-cols-1 pair:h-full pair:grid-rows-[auto_minmax(0,1fr)] wide:grid-cols-[264px_minmax(0,1fr)] wide:grid-rows-none">
        {side}{main}
      </div>
    </div>
  );
}
export const halves = 'grid grid-cols-1 pair:h-full pair:grid-cols-[minmax(0,1fr)_minmax(0,1.32fr)] pair:grid-rows-[minmax(0,1fr)]';
