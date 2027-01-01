import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { meetingsKeys } from '@/hooks/meetingKeys';
import { webAccount } from '@/lib/web';
import { t } from '@/i18n';

/** Says who is who in a transcript. The desktop app knows voices (SpeakerReviewPanel); this only needs a name. */
export function WebSpeakerNames({ summaryFile, transcript, waiting, saveEdits }: { summaryFile: string; transcript: string; waiting: boolean; saveEdits: () => Promise<boolean> }) {
  const qc = useQueryClient();
  const account = webAccount();
  const [open, setOpen] = React.useState(false);
  const [working, setWorking] = React.useState(false);
  const [error, setError] = React.useState('');
  const speakers = React.useMemo(() => account?.speakersIn({ diarised_text: transcript }) ?? [], [account, transcript]);
  const list = React.useId();
  if (!account || waiting || !speakers.length) return null;
  const unnamed = speakers.some((name) => /^Speaker /.test(name));

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setWorking(true);
    setError('');
    try {
      // Or an edit that is saved later would put the old names back.
      if (!(await saveEdits())) throw new Error(t('web.speakers.unsaved'));
      await account!.nameSpeakers(summaryFile, Object.fromEntries(speakers.map((name, i) => [name, String(data.get(`speaker-${i}`) ?? '')])));
      await qc.invalidateQueries({ queryKey: meetingsKeys.all });
      setOpen(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setWorking(false);
    }
  }

  return (
    <section className="flex flex-col gap-3" data-testid="web-speaker-names">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13.5px]" style={{ color: 'var(--fg-2)' }}>{unnamed ? t('web.speakers.unnamed') : t('web.speakers.named', { names: speakers.join(', ') })}</p>
        {!open && <Button size="sm" variant="outline" onClick={() => setOpen(true)}>{unnamed ? t('web.speakers.start') : t('web.speakers.change')}</Button>}
      </div>
      {open && (
        <form className="grid max-w-[420px] gap-3" onSubmit={(event) => void save(event)} key={speakers.join()}>
          <datalist id={list}>
            <option value={t('web.speakers.clinician')} />
            <option value={t('web.speakers.patient')} />
            <option value={t('web.speakers.family')} />
          </datalist>
          {speakers.map((name, i) => (
            <Field key={name} label={name} hint={firstWords(transcript, name)}>
              <Input name={`speaker-${i}`} list={list} maxLength={60} autoComplete="off" placeholder={t('web.speakers.placeholder')} defaultValue={/^Speaker /.test(name) ? '' : name} autoFocus={i === 0} />
            </Field>
          ))}
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={working}>{t('web.speakers.save')}</Button>
            <Button type="button" size="sm" variant="outline" disabled={working} onClick={() => setOpen(false)}>{t('web.cancel')}</Button>
          </div>
          {error && <p role="alert" className="text-[13px]" style={{ color: 'var(--danger)' }}>{error}</p>}
        </form>
      )}
    </section>
  );
}

/** The start of what somebody said, which is how a clinician knows who it was. */
function firstWords(transcript: string, name: string): string {
  const said = transcript.split('\n').find((line) => line.includes(`] [${name}] `))?.split(`] [${name}] `)[1] ?? '';
  return said ? `“${said.length > 90 ? `${said.slice(0, 90).trimEnd()}…` : said}”` : '';
}
