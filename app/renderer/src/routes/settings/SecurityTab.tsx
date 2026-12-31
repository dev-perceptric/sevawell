import * as React from 'react';
import { PasscodeDialog, type PasscodeMode } from '@/components/PasscodeDialog';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useAccessLog, useClinicalAction, useClinicalStatus, useStorageSafety } from '@/hooks/useClinical';
import { useMeetings } from '@/hooks/useMeetings';
import { ipc, type AccessLogEntry, type StorageSafety } from '@/lib/ipc';
import { t } from '@/i18n';
import { COMPACT_BTN, COMPACT_TRIGGER, SectionHeading, SettingRow, SubSettings } from './primitives';

const minutesLabel = (minutes: number) =>
  minutes === 1 ? t('settings.security.idle.one') : t('settings.security.idle.many', { minutes });

function diskText(safety: StorageSafety | undefined) {
  if (!safety) return t('settings.security.disk.checking');
  if (safety.cloudFolder) return t('settings.security.disk.cloudFolder');
  if (safety.disk === 'on') return t('settings.security.disk.on');
  return safety.disk === 'off' ? t('settings.security.disk.off') : t('settings.security.disk.unknown');
}

function actionText(action: string) {
  switch (action) {
    case 'opened': return t('settings.security.action.opened');
    case 'opened-shared': return t('settings.security.action.opened-shared');
    case 'asked-ai': return t('settings.security.action.asked-ai');
    case 'changed': return t('settings.security.action.changed');
    case 'deleted': return t('settings.security.action.deleted');
    case 'restored': return t('settings.security.action.restored');
    case 'exported': return t('settings.security.action.exported');
    case 'shared': return t('settings.security.action.shared');
    case 'unshared': return t('settings.security.action.unshared');
    case 'imported': return t('settings.security.action.imported');
    case 'played': return t('settings.security.action.played');
    case 'read-by-app': return t('settings.security.action.read-by-app');
    case 'locked': return t('settings.security.action.locked');
    case 'unlocked': return t('settings.security.action.unlocked');
    case 'unlock-failed': return t('settings.security.action.unlock-failed');
    case 'passcode-set': return t('settings.security.action.passcode-set');
    case 'passcode-removed': return t('settings.security.action.passcode-removed');
    case 'outside-services-on': return t('settings.security.action.outside-services-on');
    case 'outside-services-off': return t('settings.security.action.outside-services-off');
    case 'disk-check-on': return t('settings.security.action.disk-check-on');
    case 'disk-check-off': return t('settings.security.action.disk-check-off');
    default: return action;
  }
}

const TIME_FORMAT: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' };
const CELL = 'py-2 pr-4 font-normal';

export function SecurityTab() {
  const status = useClinicalStatus();
  const safety = useStorageSafety();
  const [dialog, setDialog] = React.useState<PasscodeMode>('set');
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const lock = useClinicalAction(() => ipc().clinical.lock());
  const setIdle = useClinicalAction((minutes: number) => ipc().clinical.setIdleMinutes(minutes));
  const setOutside = useClinicalAction((allowed: boolean) => ipc().clinical.setOutsideServices(allowed));
  const setDisk = useClinicalAction((required: boolean) => ipc().clinical.setRequireDiskEncryption(required));
  const error = status.error ?? lock.error ?? setIdle.error ?? setOutside.error ?? setDisk.error;

  const s = status.data;
  const ask = (mode: PasscodeMode) => { setDialog(mode); setDialogOpen(true); };

  return (
    <section data-settings-tab="security">
      {error && <p role="alert" className="pt-4 text-[13px]" style={{ color: 'var(--danger)' }}>{error.message}</p>}
      {s && (
        <>
          <SettingRow
            label={t('settings.security.passcode.label')}
            description={!s.hasPasscode ? t('settings.security.passcode.off') : s.touchId ? t('settings.security.passcode.onTouchId') : t('settings.security.passcode.on')}
            noBorder={s.hasPasscode}
          >
            {s.hasPasscode ? (
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" className={COMPACT_BTN} onClick={() => ask('remove')}>{t('settings.security.passcode.remove')}</Button>
                <Button variant="outline" size="sm" className={COMPACT_BTN} onClick={() => ask('change')}>{t('settings.security.passcode.change')}</Button>
                <Button size="sm" className={COMPACT_BTN} onClick={() => lock.mutate([])}>{t('settings.security.passcode.lockNow')}</Button>
              </div>
            ) : (
              <Button size="sm" className={COMPACT_BTN} onClick={() => ask('set')}>{t('settings.security.passcode.set')}</Button>
            )}
          </SettingRow>
          {s.hasPasscode && (
            <SubSettings divider>
              <SettingRow label={t('settings.security.idle.label')} description={t('settings.security.idle.description')}>
                <Select value={String(s.idleMinutes)} onValueChange={(v) => setIdle.mutate([Number(v)])}>
                  <SelectTrigger className={COMPACT_TRIGGER}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {s.idleChoices.map((m) => <SelectItem key={m} value={String(m)}>{minutesLabel(m)}</SelectItem>)}
                  </SelectContent>
                </Select>
              </SettingRow>
            </SubSettings>
          )}
          <SettingRow label={t('settings.security.disk.label')} description={diskText(safety.data)}>
            <Switch checked={s.requireDiskEncryption} disabled={setDisk.isPending} onCheckedChange={(v) => setDisk.mutate([v])} />
          </SettingRow>
          <SettingRow label={t('settings.security.outside.label')} description={t('settings.security.outside.description')} noBorder>
            <Switch checked={s.outsideServices} disabled={setOutside.isPending} onCheckedChange={(v) => setOutside.mutate([v])} />
          </SettingRow>
        </>
      )}
      <AccessRecord />
      <PasscodeDialog mode={dialog} open={dialogOpen} onClose={() => setDialogOpen(false)} />
    </section>
  );
}

function AccessRecord() {
  const meetings = useMeetings();
  const names = React.useMemo(
    () => new Map((meetings.data ?? []).map((m) => [m.session_info.summary_file ?? '', m.session_info.name])),
    [meetings.data],
  );
  const files = React.useMemo(() => [...names.keys()].filter(Boolean), [names]);
  const log = useAccessLog(files);

  const noteName = (entry: AccessLogEntry) => {
    if (!entry.note) return '';
    const name = entry.file ? names.get(entry.file) : null;
    return name ?? t('settings.security.record.goneNote', { id: entry.note.slice(0, 8) });
  };

  return (
    <>
      <SectionHeading>{t('settings.security.record.heading')}</SectionHeading>
      <p className="m-0 mb-4 text-[13px] leading-[1.5]" style={{ color: 'var(--fg-2)' }}>{t('settings.security.record.description')}</p>
      {log.error && <p role="alert" className="text-[13px]" style={{ color: 'var(--danger)' }}>{log.error.message}</p>}
      {log.data?.length === 0 && <p className="text-[13px]" style={{ color: 'var(--fg-2)' }}>{t('settings.security.record.empty')}</p>}
      {Boolean(log.data?.length) && (
        <table className="w-full table-fixed border-collapse text-left text-[13px]" data-access-record>
          <thead style={{ color: 'var(--fg-2)' }}>
            <tr>
              <th scope="col" className={CELL}>{t('settings.security.record.when')}</th>
              <th scope="col" className={CELL}>{t('settings.security.record.what')}</th>
              <th scope="col" className={CELL}>{t('settings.security.record.note')}</th>
              <th scope="col" className={CELL}>{t('settings.security.record.who')}</th>
            </tr>
          </thead>
          <tbody>
            {log.data?.map((entry, i) => (
              <tr key={`${entry.time}-${i}`} style={{ borderTop: '1px solid var(--border-subtle)' }}>
                <td className="py-2 pr-4 tabular-nums">{new Date(entry.time).toLocaleString([], TIME_FORMAT)}</td>
                <td className="py-2 pr-4">{actionText(entry.action)}</td>
                <td className="truncate py-2 pr-4">{noteName(entry)}</td>
                <td className="truncate py-2">{entry.user}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
