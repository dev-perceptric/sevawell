/** What a patient sees: /book/NAME to choose a time, and /visit/#TOKEN to move or cancel it later. */
import { ArrowLeft, CalendarCheck, ChevronLeft, ChevronRight, Clock, Globe, Video } from 'lucide-react';
import { type FormEvent, type ReactNode, StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ApiError, call, json } from './api';
import { Button } from './components/ui/button';
import { Input } from './components/ui/input';
import { Label } from './components/ui/label';
import './theme.css';

type Type = { id: string; name: string; minutes: number; video: boolean };
type Page = { name: string; intro: string; timezone: string; types: Type[] };
type Visit = {
  clinic: string; timezone: string; name: string; type: Type; slug: string;
  start: string; end: string; link: string; over: boolean; can_move: boolean;
};

const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const ask = async <T,>(url: string, body?: unknown): Promise<T> => (await call(url, body === undefined ? undefined : json(body))).json();
const told = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong. Please try again.');
/** A day as the visitor's own calendar has it, such as 2027-01-05. */
const dayOf = (date: Date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
const timeOf = (at: string) => new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const longDay = (at: string | Date) => new Date(at).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
const zoneName = (at?: string) => {
  const short = new Intl.DateTimeFormat(undefined, { timeZoneName: 'short' }).formatToParts(at ? new Date(at) : new Date()).find((part) => part.type === 'timeZoneName')?.value;
  return `${zone.replaceAll('_', ' ')}${short ? ` (${short})` : ''}`;
};

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[760px] flex-col px-5 py-8 sm:py-14">
      <div className="grow">{children}</div>
      <p className="mt-12 flex items-center gap-2 text-sm text-muted-foreground"><img src="/icon.svg" alt="" className="size-5" />Booking by Sevawell</p>
    </main>
  );
}

function Problem({ children }: { children: string }) {
  return children ? <p role="alert" className="text-sm text-destructive">{children}</p> : null;
}

/** When something cannot be shown at all. */
function Closed({ title, children, again }: { title: string; children: string; again?: () => void }) {
  return (
    <Shell>
      <h1 className="text-4xl">{title}</h1>
      <p role="alert" className="mt-4 max-w-[52ch] text-muted-foreground">{children}</p>
      {again && <Button className="mt-6" onClick={again}>Try again</Button>}
    </Shell>
  );
}

function About({ type }: { type: Type }) {
  return (
    <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
      <span className="flex items-center gap-1.5"><Clock aria-hidden className="size-4" />{type.minutes} minutes</span>
      {type.video && <span className="flex items-center gap-1.5"><Video aria-hidden className="size-4" />Video call</span>}
    </span>
  );
}

/** A month to choose a day from, and the free times of that day. */
function Times({ slug, type, tries = 0, onPick }: { slug: string; type: Type; tries?: number; onPick: (start: string) => void }) {
  const [times, setTimes] = useState<string[]>();
  const [error, setError] = useState('');
  const [again, setAgain] = useState(0);
  const [month, setMonth] = useState<Date>();
  const [day, setDay] = useState('');
  useEffect(() => {
    let here = true;
    setTimes(undefined);
    setError('');
    ask<{ times: string[] }>(`/api/book/${slug}/times?type=${encodeURIComponent(type.id)}`).then((found) => {
      if (!here) return;
      setTimes(found.times);
      const first = found.times[0] && new Date(found.times[0]);
      if (first) {
        setMonth(new Date(first.getFullYear(), first.getMonth()));
        setDay(dayOf(first));
      }
    }, (reason) => { if (here) setError(told(reason)); });
    return () => { here = false; };
  }, [slug, type.id, again, tries]);

  const byDay = useMemo(() => {
    const days = new Map<string, string[]>();
    for (const time of times ?? []) {
      const key = dayOf(new Date(time));
      days.set(key, [...(days.get(key) ?? []), time]);
    }
    return days;
  }, [times]);

  if (error) return <div className="grid gap-3"><Problem>{error}</Problem><div><Button variant="outline" onClick={() => setAgain(again + 1)}>Try again</Button></div></div>;
  if (!times) return <p role="status" className="text-muted-foreground">Looking for free times…</p>;
  if (!month) return <p role="status" className="max-w-[52ch] text-muted-foreground">There are no free times right now. Please check again later, or contact the clinic.</p>;

  const last = new Date(times[times.length - 1]);
  const first = new Date(times[0]);
  const move = (by: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + by));
  const length = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const dates = Array.from({ length }, (_, at) => new Date(month.getFullYear(), month.getMonth(), at + 1));
  const shown = day.startsWith(dayOf(month).slice(0, 7)) ? byDay.get(day) : undefined;
  return (
    <div className="grid gap-8 sm:grid-cols-[minmax(0,1fr)_230px]">
      <div>
        <div className="mb-2 flex items-center justify-between">
          <h3 aria-live="polite">{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h3>
          <div className="flex gap-1">
            <Button variant="ghost" size="icon" aria-label="Earlier month" disabled={dayOf(month) <= dayOf(first)} onClick={() => move(-1)}><ChevronLeft /></Button>
            <Button variant="ghost" size="icon" aria-label="Later month" disabled={month.getFullYear() * 12 + month.getMonth() >= last.getFullYear() * 12 + last.getMonth()} onClick={() => move(1)}><ChevronRight /></Button>
          </div>
        </div>
        <div aria-hidden className="grid grid-cols-7 pb-1 text-center text-sm text-muted-foreground">
          {Array.from({ length: 7 }, (_, at) => <span key={at}>{new Date(2023, 0, 1 + at).toLocaleDateString(undefined, { weekday: 'short' })}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {dates.map((date, at) => {
            const key = dayOf(date);
            const free = byDay.has(key);
            return (
              <button
                key={key} type="button" disabled={!free} aria-pressed={key === day} aria-label={longDay(date)}
                style={at === 0 ? { gridColumnStart: date.getDay() + 1 } : undefined} onClick={() => setDay(key)}
                className="grid aspect-square max-h-13 w-full place-items-center rounded-md tabular-nums transition-colors disabled:text-muted-foreground/60 enabled:bg-success-soft enabled:font-medium enabled:text-success enabled:hover:bg-brand aria-pressed:!bg-primary aria-pressed:!text-primary-foreground"
              >{date.getDate()}</button>
            );
          })}
        </div>
        <p className="mt-4 flex items-center gap-1.5 text-sm text-muted-foreground"><Globe aria-hidden className="size-4" />Times are in {zoneName(times[0])}</p>
      </div>
      <div>
        <h3 className="mb-2 flex min-h-10.5 items-center">{shown ? longDay(shown[0]) : 'Choose a day'}</h3>
        {shown && (
          <ul className="-m-1 grid max-h-[372px] grid-cols-2 gap-2 overflow-y-auto p-1 sm:grid-cols-1">
            {shown.map((time) => <li key={time}><Button variant="outline" className="w-full tabular-nums" onClick={() => onPick(time)}>{timeOf(time)}</Button></li>)}
          </ul>
        )}
      </div>
    </div>
  );
}

function Back({ onClick, children }: { onClick: () => void; children: string }) {
  return <Button variant="ghost" size="sm" className="-ml-3 mb-5 text-muted-foreground" onClick={onClick}><ArrowLeft aria-hidden />{children}</Button>;
}

/** Moves the keyboard and the screen reader to each new step. */
function Title({ children }: { children: string }) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { title.current?.focus(); }, []);
  return <h2 ref={title} tabIndex={-1} className="mb-6 text-2xl outline-none">{children}</h2>;
}

function Book({ slug }: { slug: string }) {
  const [page, setPage] = useState<Page>();
  const [error, setError] = useState<unknown>();
  const [type, setType] = useState<Type>();
  const [start, setStart] = useState('');
  const [tries, setTries] = useState(0);
  const [problem, setProblem] = useState('');
  const [working, setWorking] = useState(false);
  const [who, setWho] = useState({ name: '', email: '' });
  const load = () => {
    setError(undefined);
    ask<Page>(`/api/book/${slug}`).then((found) => {
      setPage(found);
      if (found.types.length === 1) setType(found.types[0]);
      document.title = `Book a visit with ${found.name}`;
    }, setError);
  };
  useEffect(load, [slug]);

  if (error) {
    const final = error instanceof ApiError && [404, 410].includes(error.status);
    return <Closed title={final ? 'Booking isn’t available' : 'This page didn’t load'} again={final ? undefined : load}>{told(error)}</Closed>;
  }
  if (!page) return <Shell><p role="status" className="text-muted-foreground">Loading…</p></Shell>;

  const book = async (event: FormEvent) => {
    event.preventDefault();
    setWorking(true);
    setProblem('');
    try {
      const { token } = await ask<{ token: string }>(`/api/book/${slug}`, { type: type!.id, start, ...who });
      // The private link stays behind the #, so it never reaches a server's log.
      location.replace(`/visit/?new#${token}`);
    } catch (reason) {
      setProblem(told(reason));
      if (reason instanceof ApiError && reason.status === 409) {
        setStart('');
        setTries(tries + 1);
      }
      setWorking(false);
    }
  };

  return (
    <Shell>
      <h1 className="text-4xl">{page.name}</h1>
      {page.intro && <p className="mt-3 max-w-[56ch] text-muted-foreground">{page.intro}</p>}
      <div className="mt-8 rounded-2xl border bg-card p-5 sm:p-8">
        {!type ? (
          <>
            <h2 className="mb-6 text-2xl">What would you like to book?</h2>
            <ul className="grid gap-3">
              {page.types.map((option) => (
                <li key={option.id}>
                  <button type="button" onClick={() => setType(option)} className="flex w-full items-center justify-between gap-4 rounded-lg border border-input/60 p-4 text-left transition-colors hover:bg-accent">
                    <span className="grid gap-1"><span className="font-medium">{option.name}</span><About type={option} /></span>
                    <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : !start ? (
          <>
            {page.types.length > 1 && <Back onClick={() => { setType(undefined); setProblem(''); }}>All visits</Back>}
            <Title>{`Choose a time for your ${type.name.charAt(0).toLowerCase()}${type.name.slice(1)}`}</Title>
            {problem && <div className="mb-5"><Problem>{problem}</Problem></div>}
            <Times slug={slug} type={type} tries={tries} onPick={(time) => { setStart(time); setProblem(''); }} />
          </>
        ) : (
          <>
            <Back onClick={() => { setStart(''); setProblem(''); }}>Other times</Back>
            <Title>Your details</Title>
            <div className="mb-6 grid gap-1 rounded-lg bg-muted p-4">
              <p className="font-medium">{type.name}</p>
              <p>{longDay(start)} at {timeOf(start)}</p>
              <p className="text-sm text-muted-foreground">{zoneName(start)}</p>
            </div>
            <form onSubmit={book} className="grid max-w-[400px] gap-5">
              <div className="grid gap-2">
                <Label htmlFor="name">Your name</Label>
                <Input id="name" autoComplete="name" required maxLength={80} value={who.name} onChange={(event) => setWho({ ...who, name: event.target.value })} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="email">Your email</Label>
                <Input id="email" type="email" autoComplete="email" required maxLength={254} value={who.email} aria-describedby="email-hint" onChange={(event) => setWho({ ...who, email: event.target.value })} />
                <p id="email-hint" className="text-sm text-muted-foreground">The calendar invitation goes here, with a private link to move or cancel your visit.</p>
              </div>
              <div><Button type="submit" size="lg" disabled={working}>{working ? 'Booking…' : 'Book this visit'}</Button></div>
              <Problem>{problem}</Problem>
            </form>
          </>
        )}
      </div>
    </Shell>
  );
}

function Booked({ token, fresh }: { token: string; fresh: boolean }) {
  const [visit, setVisit] = useState<Visit>();
  const [error, setError] = useState<unknown>();
  const [step, setStep] = useState<'show' | 'move' | 'cancel' | 'cancelled'>('show');
  const [note, setNote] = useState(fresh ? 'Your visit is booked' : '');
  const [problem, setProblem] = useState('');
  const [tries, setTries] = useState(0);
  const [working, setWorking] = useState(false);
  const load = () => {
    setError(undefined);
    return ask<Visit>('/api/visit', { token }).then((found) => { setVisit(found); document.title = `Your visit with ${found.clinic}`; }, setError);
  };
  useEffect(() => { void load(); }, [token]);

  if (error) {
    const final = error instanceof ApiError && [404, 409, 422].includes(error.status);
    return <Closed title={final ? 'We can’t show this visit' : fresh ? 'One moment, please' : 'This page didn’t load'} again={final ? undefined : () => void load()}>{final && error.status === 422 ? 'Part of this link is missing. Please open it again from your invitation.' : told(error)}</Closed>;
  }
  if (!visit) return <Shell><p role="status" className="text-muted-foreground">Loading your visit…</p></Shell>;
  if (step === 'cancelled') {
    return (
      <Shell>
        <h1 className="text-4xl">Your visit is cancelled</h1>
        <p role="status" className="mt-4 max-w-[52ch] text-muted-foreground">{visit.clinic} can see this in their calendar, so there’s nothing else you need to do.</p>
        {visit.can_move && <Button asChild className="mt-6"><a href={`/book/${visit.slug}`}>Book another time</a></Button>}
      </Shell>
    );
  }

  const act = async (what: 'move' | 'cancel', body: object) => {
    setWorking(true);
    setProblem('');
    try {
      await ask(`/api/visit/${what}`, { token, ...body });
      if (what === 'cancel') setStep('cancelled');
      else {
        await load();
        setNote('Your visit is moved');
        setStep('show');
      }
    } catch (reason) {
      setProblem(told(reason));
      if (reason instanceof ApiError && reason.status === 409) setTries(tries + 1);
    } finally {
      setWorking(false);
    }
  };

  return (
    <Shell>
      <h1 className="flex items-center gap-3 text-4xl">{note && <CalendarCheck aria-hidden className="size-9 shrink-0 text-success" strokeWidth={1.6} />}<span role={note ? 'status' : undefined}>{note || 'Your visit'}</span></h1>
      {note && !visit.over && <p className="mt-3 max-w-[56ch] text-muted-foreground">{fresh && note === 'Your visit is booked' ? 'An invitation is on its way to your email.' : 'Your calendar invitation will update to the new time.'} You can come back to this page from the link inside it.</p>}
      <div className="mt-8 rounded-2xl border bg-card p-5 sm:p-8">
        <div className="grid gap-1.5">
          <h2 className="text-2xl">{visit.type.name} with {visit.clinic}</h2>
          <p className="text-lg">{longDay(visit.start)}, {timeOf(visit.start)} to {timeOf(visit.end)}</p>
          <p className="text-sm text-muted-foreground">{zoneName(visit.start)}</p>
        </div>
        {visit.link && !visit.over && <Button asChild variant="brand" className="mt-5"><a href={visit.link} rel="noreferrer"><Video aria-hidden />Join the video call</a></Button>}
        {visit.over && <p className="mt-5 text-muted-foreground">This visit has already started or is over, so it can’t be changed here.</p>}
        {!visit.over && step === 'show' && (
          <div className="mt-6 flex flex-wrap gap-2 border-t pt-6">
            {visit.can_move && <Button variant="outline" onClick={() => setStep('move')}>Move this visit</Button>}
            <Button variant="outline" onClick={() => setStep('cancel')}>Cancel this visit</Button>
          </div>
        )}
        {step === 'cancel' && (
          <div className="mt-6 grid gap-4 border-t pt-6">
            <p>Would you like to cancel this visit? The time will open up for somebody else.</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="destructive" disabled={working} onClick={() => void act('cancel', {})}>{working ? 'Cancelling…' : 'Yes, cancel it'}</Button>
              <Button variant="outline" disabled={working} onClick={() => { setStep('show'); setProblem(''); }}>Keep my visit</Button>
            </div>
            <Problem>{problem}</Problem>
          </div>
        )}
        {step === 'move' && (
          <div className="mt-6 border-t pt-6">
            <Back onClick={() => { setStep('show'); setProblem(''); }}>Keep this time</Back>
            <Title>Choose a new time</Title>
            {problem && <div className="mb-5"><Problem>{problem}</Problem></div>}
            {working ? <p role="status" className="text-muted-foreground">Moving your visit…</p> : <Times slug={visit.slug} type={visit.type} tries={tries} onPick={(start) => void act('move', { start })} />}
          </div>
        )}
      </div>
    </Shell>
  );
}

const slug = /^\/book\/([^/]+)/.exec(location.pathname)?.[1];
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {slug ? <Book slug={slug} /> : location.pathname.startsWith('/visit') ? <Booked token={location.hash.slice(1)} fresh={location.search === '?new'} />
      : <Closed title="Booking isn’t available">There’s no booking page here. Please check the link.</Closed>}
  </StrictMode>,
);
