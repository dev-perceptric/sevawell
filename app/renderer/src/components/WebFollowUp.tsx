import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { webAccount } from '@/lib/web';
import { t } from '@/i18n';

/** Long links are cut by some email apps, and the end of an email would go missing without a word. */
const MAX_LINK = 1900;

/** Drafts an email to the patient. Sevawell never sends it: the clinician does, from their own email. */
export function WebFollowUp({ summaryFile, onClose }: { summaryFile: string | null; onClose: () => void }) {
  const [draft, setDraft] = React.useState<{ subject: string; body: string } | null>(null);
  const [error, setError] = React.useState('');
  const [copied, setCopied] = React.useState(false);
  const [round, setRound] = React.useState(0);
  React.useEffect(() => {
    if (!summaryFile) return;
    let gone = false;
    setDraft(null);
    setError('');
    setCopied(false);
    webAccount()?.followUp(summaryFile).then(
      (email) => { if (!gone) setDraft(email); },
      (reason) => { if (!gone) setError(reason instanceof Error ? reason.message : String(reason)); },
    );
    return () => { gone = true; };
  }, [summaryFile, round]);
  const change = (part: Partial<{ subject: string; body: string }>) => {
    setCopied(false);
    setDraft((now) => now && { ...now, ...part });
  };
  const link = draft && `mailto:?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body.replace(/\r?\n/g, '\r\n'))}`;
  return (
    <Dialog open={summaryFile !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-xl" data-testid="web-follow-up">
        <DialogHeader>
          <DialogTitle>{t('web.followUp.title')}</DialogTitle>
          <DialogDescription>{t('web.followUp.body')}</DialogDescription>
        </DialogHeader>
        {error ? (
          <p role="alert" className="text-[13.5px]" style={{ color: 'var(--danger)' }}>{error}</p>
        ) : draft ? (
          <div className="grid gap-3">
            <Field label={t('web.followUp.subject')}><Input value={draft.subject} onChange={(event) => change({ subject: event.target.value })} /></Field>
            <Field label={t('web.followUp.message')}><textarea className="min-h-[260px] w-full rounded-md border border-input bg-background px-3 py-2 text-[14px] font-normal leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" value={draft.body} onChange={(event) => change({ body: event.target.value })} /></Field>
          </div>
        ) : (
          <p role="status" className="py-10 text-center text-[13.5px]" style={{ color: 'var(--fg-2)' }}>{t('web.followUp.writing')}</p>
        )}
        <DialogFooter>
          {error && <Button variant="outline" onClick={() => setRound((n) => n + 1)}>{t('web.unreachable.retry')}</Button>}
          {draft && link && (
            <>
              <Button
                variant="outline"
                onClick={() => void navigator.clipboard.writeText(`${draft.subject}\n\n${draft.body}`).then(() => setCopied(true), () => setError(t('web.followUp.noCopy')))}
              >
                {copied ? t('meeting.copied') : t('web.followUp.copy')}
              </Button>
              {link.length <= MAX_LINK && <Button asChild><a href={link}>{t('web.followUp.open')}</a></Button>}
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
