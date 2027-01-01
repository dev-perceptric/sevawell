import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Plus, Trash2 } from 'lucide-react';
import { MeetingsShell } from '@/components/MeetingsShell';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useGoogleCalendarAuth, useOutlookCalendarAuth } from '@/hooks/useCalendarEvents';
import { t } from '@/i18n';
import { navigate } from '@/lib/router';
import { webAccount, type Booking, type BookingPage, type WebAccount } from '@/lib/web';
import { Calendars, Problem, Section, useAction } from '@/routes/WebAccountPage';

const WEEK = [1, 2, 3, 4, 5, 6, 0];
const LENGTHS = [15, 20, 30, 40, 45, 50, 60, 75, 90, 120];
const soft = { color: 'var(--fg-2)' };
const strong = { color: 'var(--fg-1)' };

// 2023-01-01 was a Sunday.
const dayName = (day: number) => new Date(Date.UTC(2023, 0, 1 + day)).toLocaleDateString(undefined, { weekday: 'long', timeZone: 'UTC' });
const zones = (now: string) => [...new Set([now, ...Intl.supportedValuesOf('timeZone')])];

function noticeName(hours: number) {
  if (!hours) return t('web.booking.noticeNow');
  if (hours < 24) return t('web.booking.noticeHours', { count: hours });
  return hours === 24 ? t('web.booking.noticeDay') : t('web.booking.noticeDays', { count: hours / 24 });
}

const firstPage = (account: WebAccount, calendar: BookingPage['calendar']): BookingPage => ({
  on: false,
  name: account.me.user.name,
  intro: '',
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  calendar,
  types: [
    { id: 'first', name: t('web.booking.first'), minutes: 45, video: false },
    { id: 'follow-up', name: t('web.booking.followUp'), minutes: 30, video: false },
  ],
  hours: [1, 2, 3, 4, 5].map((day) => ({ day, start: '09:00', end: '17:00' })),
  notice: 24,
  days: 30,
  gap: 0,
});

/** The clinician's side of online booking. Patients see web/site/src/book.tsx. */
export function WebScheduling() {
  const account = webAccount();
  if (!account) return null;
  return (
    <MeetingsShell activeSummaryFile={null}>
      <div className="mx-auto w-full max-w-[640px] px-6 pb-32 pt-8">
        <h1 className="text-[28px] font-medium leading-tight" style={strong}>{t('web.booking.title')}</h1>
        <p className="mt-2 text-[14px] leading-relaxed" style={soft}>{t('web.booking.body')}</p>
        {account.me.calendar.on ? <Connected account={account} /> : (
          <Section title={t('web.calendarKey.title')} body={t('web.booking.needsKey')}>
            <div><Button variant="outline" size="sm" onClick={() => navigate('/settings')}>{t('web.booking.openAccount')}</Button></div>
          </Section>
        )}
      </div>
    </MeetingsShell>
  );
}

function Connected({ account }: { account: WebAccount }) {
  // Read again once a calendar is connected or disconnected.
  const google = useGoogleCalendarAuth().status.data?.connected;
  const outlook = useOutlookCalendarAuth().status.data?.connected;
  const booking = useQuery({ queryKey: ['web-booking', google, outlook], queryFn: account.booking, staleTime: Infinity, refetchOnWindowFocus: false });
  const { data } = booking;
  if (booking.isError) {
    return (
      <div className="mt-8 grid gap-3">
        <Problem>{booking.error.message}</Problem>
        <div><Button variant="outline" size="sm" onClick={() => void booking.refetch()}>{t('web.booking.retry')}</Button></div>
      </div>
    );
  }
  if (!data) return <p role="status" className="mt-8 text-[13.5px]" style={soft}>{t('web.booking.loading')}</p>;
  if (!data.calendars.length) return <Section title={t('web.calendar.title')} body={t('web.booking.calendarBody')}><Calendars /></Section>;
  return <Editor key={data.calendars.join()} account={account} booking={data} />;
}

function Editor({ account, booking }: { account: WebAccount; booking: Booking }) {
  const queries = useQueryClient();
  const action = useAction();
  const [done, setDone] = React.useState('');
  const [page, setPage] = React.useState<BookingPage>(() => {
    const saved = booking.page ?? firstPage(account, booking.calendars[0]);
    return booking.calendars.includes(saved.calendar) ? saved : { ...saved, calendar: booking.calendars[0] };
  });
  const change = (next: Partial<BookingPage>) => {
    setDone('');
    setPage((now) => ({ ...now, ...next }));
  };
  // Turning booking off must always work, so it leaves half-finished changes on the screen out of it.
  const save = (on: boolean) => action.run(async () => {
    setDone('');
    const was = page.on;
    const saved = await account.saveBooking(on || !booking.page ? { ...page, on } : { ...booking.page, on });
    // Only what the server decided: somebody may already be typing again.
    setPage((now) => ({ ...now, on }));
    setDone(on === was ? t('web.booking.saved') : on ? t('web.booking.turnedOn') : t('web.booking.turnedOff'));
    queries.setQueriesData({ queryKey: ['web-booking'] }, saved);
    // What is kept for other calendars is out of date now.
    queries.removeQueries({ queryKey: ['web-booking'], type: 'inactive' });
  });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void save(page.on);
      }}
    >
      {booking.link && (
        <Section title={t('web.booking.link')} body={page.on ? t('web.booking.linkOn') : t('web.booking.linkOff')}>
          <LinkRow link={booking.link} on={page.on} />
        </Section>
      )}

      <Section title={t('web.booking.types')} body={t('web.booking.typesBody')}><Types page={page} change={change} /></Section>

      <Section title={t('web.booking.hours')} body={t('web.booking.hoursBody')}>
        <ul className="grid gap-2">{WEEK.map((day) => <Day key={day} day={day} page={page} change={change} />)}</ul>
        <div className="mt-2 max-w-[340px]">
          <Field label={t('web.booking.timezone')}>
            <Pick value={page.timezone} options={zones(page.timezone).map((zone) => [zone, zone.replaceAll('_', ' ')])} onPick={(timezone) => change({ timezone })} />
          </Field>
        </div>
      </Section>

      <Section title={t('web.booking.rules')}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('web.booking.notice')}>
            <Pick
              value={page.notice}
              options={[0, 2, 4, 12, 24, 48, 72, 168].map((hours) => [hours, noticeName(hours)])}
              onPick={(notice) => change({ notice: Number(notice) })}
            />
          </Field>
          <Field label={t('web.booking.days')}>
            <Pick value={page.days} options={[7, 14, 30, 60, 90].map((days) => [days, t('web.booking.daysCount', { count: days })])} onPick={(days) => change({ days: Number(days) })} />
          </Field>
          <Field label={t('web.booking.gap')}>
            <Pick value={page.gap} options={[0, 5, 10, 15, 30].map((gap) => [gap, gap ? t('web.booking.minutes', { count: gap }) : t('web.booking.gapNone')])} onPick={(gap) => change({ gap: Number(gap) })} />
          </Field>
          {booking.calendars.length > 1 && (
            <Field label={t('web.booking.calendar')}>
              <Pick
                value={page.calendar}
                options={booking.calendars.map((calendar) => [calendar, calendar === 'google' ? t('web.calendar.google') : t('web.calendar.outlook')])}
                onPick={(calendar) => change({ calendar: calendar as BookingPage['calendar'] })}
              />
            </Field>
          )}
        </div>
      </Section>

      <Section title={t('web.booking.page')}>
        <Field label={t('web.booking.name')}><Input value={page.name} maxLength={80} required onChange={(event) => change({ name: event.target.value })} /></Field>
        <Field label={t('web.booking.intro')} hint={t('web.booking.introHint')}><Input value={page.intro} maxLength={300} onChange={(event) => change({ intro: event.target.value })} /></Field>
      </Section>

      <div className="mt-8 grid gap-3 border-t pt-6" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="flex flex-wrap gap-2">
          {page.on ? (
            <>
              <Button type="submit" size="sm" disabled={action.working}>{t('web.booking.save')}</Button>
              <Button type="button" variant="outline" size="sm" disabled={action.working} onClick={() => void save(false)}>{t('web.booking.turnOff')}</Button>
            </>
          ) : (
            <Button type="button" size="sm" disabled={action.working} onClick={(event) => { if (event.currentTarget.form?.reportValidity()) void save(true); }}>{t('web.booking.turnOn')}</Button>
          )}
        </div>
        <Problem>{action.error}</Problem>
        {done && <p role="status" className="text-[13px]" style={soft}>{done}</p>}
      </div>
    </form>
  );
}

function LinkRow({ link, on }: { link: string; on: boolean }) {
  const [copied, setCopied] = React.useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input readOnly value={link} aria-label={t('web.booking.link')} className="min-w-0 flex-1 basis-[240px]" onFocus={(event) => event.currentTarget.select()} />
      <Button type="button" variant="outline" size="sm" onClick={() => void navigator.clipboard.writeText(link).then(() => setCopied(true), () => {})}>
        {copied ? t('web.booking.copied') : t('web.booking.copy')}
      </Button>
      {on && (
        <Button asChild variant="outline" size="sm">
          <a href={link} target="_blank" rel="noreferrer">{t('web.booking.open')}<ExternalLink aria-hidden className="size-[13px]" /></a>
        </Button>
      )}
    </div>
  );
}

type Part = { page: BookingPage; change: (next: Partial<BookingPage>) => void };

function Types({ page, change }: Part) {
  const set = (id: string, next: Partial<BookingPage['types'][number]>) => change({ types: page.types.map((type) => (type.id === id ? { ...type, ...next } : type)) });
  return (
    <>
      <ul className="grid gap-3">
        {page.types.map((type, at) => {
          const number = at + 1;
          return (
            <li key={type.id} className="flex flex-wrap items-center gap-2">
              <Input
                value={type.name} maxLength={80} required aria-label={t('web.booking.typeName', { number })}
                className="min-w-0 flex-1 basis-[180px]" onChange={(event) => set(type.id, { name: event.target.value })}
              />
              <div className="w-[130px]">
                <Pick
                  label={t('web.booking.typeLength', { number })} value={type.minutes}
                  options={LENGTHS.map((minutes) => [minutes, t('web.booking.minutes', { count: minutes })])}
                  onPick={(minutes) => set(type.id, { minutes: Number(minutes) })}
                />
              </div>
              <div className="flex items-center gap-2 px-1 text-[13px]" style={strong}>
                <Switch checked={type.video} aria-label={t('web.booking.typeVideoFor', { number })} onCheckedChange={(video) => set(type.id, { video })} />
                <span aria-hidden>{t('web.booking.typeVideo')}</span>
              </div>
              <Button
                type="button" variant="ghost" size="icon" disabled={page.types.length === 1} aria-label={t('web.booking.typeRemove', { number })}
                onClick={() => change({ types: page.types.filter((other) => other.id !== type.id) })}
              ><Trash2 className="size-[15px]" /></Button>
            </li>
          );
        })}
      </ul>
      {page.types.length < 10 && (
        <div>
          <Button type="button" variant="outline" size="sm" onClick={() => change({ types: [...page.types, { id: crypto.randomUUID(), name: '', minutes: 30, video: false }] })}>
            <Plus aria-hidden className="size-[14px]" />{t('web.booking.typeAdd')}
          </Button>
        </div>
      )}
    </>
  );
}

function Day({ day, page, change }: Part & { day: number }) {
  const name = dayName(day);
  const open = page.hours.find((hours) => hours.day === day);
  const others = page.hours.filter((hours) => hours.day !== day);
  const set = (next: { start?: string; end?: string }) => open && change({ hours: [...others, { ...open, ...next }] });
  return (
    <li className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-2">
      <Switch checked={Boolean(open)} aria-label={name} onCheckedChange={(on) => change({ hours: on ? [...others, { day, start: '09:00', end: '17:00' }] : others })} />
      <span aria-hidden className="w-[88px] text-[14px]" style={strong}>{name}</span>
      {open ? (
        <div className="flex items-center gap-2">
          <Input type="time" required className="w-[118px]" aria-label={t('web.booking.from', { day: name })} value={open.start} onChange={(event) => set({ start: event.target.value })} />
          <Input type="time" required className="w-[118px]" aria-label={t('web.booking.to', { day: name })} min={open.start} value={open.end} onChange={(event) => set({ end: event.target.value })} />
        </div>
      ) : <span className="text-[13.5px]" style={soft}>{t('web.booking.closed')}</span>}
    </li>
  );
}

/** The browser's own list, which also works well on a phone. */
function Pick({ value, options, onPick, label }: { value: string | number; options: Array<[string | number, string]>; onPick: (value: string) => void; label?: string }) {
  return (
    <select
      value={value} aria-label={label} onChange={(event) => onPick(event.target.value)}
      className="h-9 w-full rounded-md border border-border bg-transparent px-2 text-sm font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {options.map(([key, text]) => <option key={key} value={key} label={text} />)}
    </select>
  );
}
