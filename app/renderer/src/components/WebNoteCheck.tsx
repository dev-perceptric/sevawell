import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { webAccount, type Finding } from '@/lib/web';
import { t } from '@/i18n';

const kinds = (): Record<Finding['kind'], string> => ({
  not_in_session: t('web.check.notInSession'), different: t('web.check.different'), left_out: t('web.check.leftOut'),
});

/** Shows where a note and the visit don't match. It changes nothing: the clinician decides. */
export function WebNoteCheck({ summaryFile, report, onClose }: { summaryFile: string | null; report: string; onClose: () => void }) {
  const [findings, setFindings] = React.useState<Finding[] | null>(null);
  const [error, setError] = React.useState('');
  const [round, setRound] = React.useState(0);
  React.useEffect(() => {
    if (!summaryFile) return;
    let gone = false;
    setFindings(null);
    setError('');
    webAccount()?.check(summaryFile, report).then(
      (found) => { if (!gone) setFindings(found); },
      (reason) => { if (!gone) setError(reason instanceof Error ? reason.message : String(reason)); },
    );
    return () => { gone = true; };
  }, [summaryFile, report, round]);
  return (
    <Dialog open={summaryFile !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[85dvh] max-w-xl overflow-auto" data-testid="web-note-check">
        <DialogHeader>
          <DialogTitle>{t('web.check.title')}</DialogTitle>
          <DialogDescription>{t('web.check.body')}</DialogDescription>
        </DialogHeader>
        {error ? (
          <p role="alert" className="text-[13.5px]" style={{ color: 'var(--danger)' }}>{error}</p>
        ) : !findings ? (
          <p role="status" className="py-10 text-center text-[13.5px]" style={{ color: 'var(--fg-2)' }}>{t('web.check.working')}</p>
        ) : !findings.length ? (
          <p role="status" className="py-4 text-[14px]">{t('web.check.none')}</p>
        ) : (
          <ul className="grid gap-5">
            {findings.map((one, i) => (
              <li key={i} className="grid gap-1.5 border-t pt-4 text-[13.5px] leading-relaxed" style={{ borderColor: 'var(--border-subtle)' }}>
                <h3 className="text-[14px] font-medium">{kinds()[one.kind]}</h3>
                <p>{one.explanation}</p>
                {one.note_says && <Quote from={t('web.check.note')} text={one.note_says} />}
                {one.session_says && <Quote from={t('web.check.session')} text={one.session_says} />}
              </li>
            ))}
          </ul>
        )}
        {error && <DialogFooter><Button variant="outline" onClick={() => setRound((n) => n + 1)}>{t('web.unreachable.retry')}</Button></DialogFooter>}
      </DialogContent>
    </Dialog>
  );
}

function Quote({ from, text }: { from: string; text: string }) {
  return (
    <div className="grid grid-cols-[52px_1fr] gap-2" style={{ color: 'var(--fg-2)' }}>
      <span>{from}</span>
      <q className="min-w-0 break-words">{text}</q>
    </div>
  );
}
