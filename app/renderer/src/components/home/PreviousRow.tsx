import type { CSSProperties } from 'react';
import { t } from '@/i18n';
import { AudioLines, FileText, Loader2 } from 'lucide-react';
import type { Folder, Meeting } from '@/lib/ipc';
import { navigate } from '@/lib/router';
import { useMeetingsList } from '@/lib/meetingsListContext';
import { stripReasoning } from '@/lib/markdown';
import { isLiveRowFile } from '@/lib/liveMeetingRow';

interface PreviousRowProps {
  meeting: Meeting;
  folder?: Folder;
}

/** The column names above a run of PreviousRows. */
export function NotesHead() {
  return (
    <div className="notes-cols notes-head" aria-hidden="true">
      <span>{t('notesTable.name')}</span>
      <span>{t('meeting.property.space')}</span>
      <span className="notes-wide">{t('meeting.property.people')}</span>
      <span className="notes-wide">{t('meeting.property.length')}</span>
      <span className="text-right">{t('notesTable.time')}</span>
    </div>
  );
}

export function PreviousRow({ meeting, folder }: PreviousRowProps) {
  const info = meeting.session_info;
  const when = formatTime(info.processed_at ?? info.updated_at);
  const duration = formatDuration(info.duration_seconds);
  const preview = previewText(meeting);
  const participants = Array.isArray(meeting.participants)
    ? meeting.participants.length
    : 0;
  const list = useMeetingsList();
  const isLive = meeting.is_recording;
  const isProcessing = meeting.is_processing;
  const isSynthetic = isLive || isProcessing;
  const showPreview = preview && !isSynthetic;

  // Synthetic rows route to the live or processing screen instead of trying
  // to open the sentinel summary_file (which doesn't exist on disk yet).
  const targetPath = isLive
    ? '/recording'
    : isProcessing
      ? '/meetings/processing'
      : `/meetings/${encodeURIComponent(info.summary_file)}`;

  const title = info.name || 'Untitled note';

  return (
    <div
      className="notes-cols notes-row"
      data-testid="previous-row"
      data-recording={isLive ? 'true' : undefined}
      data-processing={isProcessing ? 'true' : undefined}
      role="button"
      tabIndex={0}
      draggable={!isSynthetic && !!list}
      onDragStart={(e) =>
        !isSynthetic && list?.startMeetingDrag(info.summary_file, e)
      }
      onContextMenu={(e) =>
        !isSynthetic && list?.openMeetingContextMenu(info.summary_file, e)
      }
      onClick={() => navigate(targetPath)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          navigate(targetPath);
        }
      }}
    >
      <div className="flex min-w-0 items-center gap-2">
        <FileText aria-hidden="true" className="size-4 flex-shrink-0" style={{ color: 'var(--fg-muted)' }} />
        <span className="truncate font-medium" title={showPreview ? preview : undefined}>{title}</span>
        {isLive && <LiveBadge />}
        {isProcessing && <ProcessingBadge />}
      </div>
      <div className="min-w-0">
        {folder && (
          <span className="space-tag align-middle" style={{ '--tag': folder.color } as CSSProperties}>{folder.name}</span>
        )}
      </div>
      <span className="notes-meta notes-wide">{participants > 0 ? participants : ''}</span>
      <span className="notes-meta notes-wide flex items-center gap-1">
        {duration}
        {/* Original audio still on disk. Shown only when present, never as a
            crossed-out "missing" marker: keep_recordings defaults off, so
            absence is the normal case and flagging it on most rows would be
            noise. What the icon buys is knowing, without opening the note,
            which recordings can still be re-transcribed or listened to for
            speaker review — the actions that silently disappear once the
            audio is gone. Sits beside the duration because both describe
            the recording rather than the note. */}
        {!isSynthetic && meeting.has_audio && (
          <AudioLines
            className="size-3"
            aria-label="Original audio still available"
            data-testid="previous-row-has-audio"
          >
            <title>Original audio still available</title>
          </AudioLines>
        )}
      </span>
      {/* "Now" only for the synthetic live row. A note being reprocessed is
          flagged is_processing too, but it was recorded when it was. */}
      <span className="notes-meta text-right">{isLiveRowFile(info.summary_file) ? 'Now' : (when ?? '')}</span>
    </div>
  );
}

function LiveBadge() {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium"
      style={{
        background: 'var(--recording)',
        color: '#FFFFFF',
      }}
    >
      <span
        aria-hidden
        className="inline-block size-1.5 rounded-full bg-white"
        style={{ animation: 'pulse 1.4s ease-in-out infinite' }}
      />
      Recording
    </span>
  );
}

function ProcessingBadge() {
  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium"
      style={{
        background: 'var(--surface-sunken)',
        color: 'var(--fg-2)',
        borderRadius: 'var(--radius-sm)',
      }}
    >
      <Loader2 className="size-[10px] animate-spin" aria-hidden />
      Processing
    </span>
  );
}

function formatTime(iso?: string): string | undefined {
  if (!iso) return undefined;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return undefined;
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatDuration(seconds?: number): string | undefined {
  if (!seconds || seconds <= 0) return undefined;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.max(1, Math.floor(seconds % 60)); // imported meetings have fractions
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
}

function previewText(meeting: Meeting): string | undefined {
  const summary = meeting.summary ? stripReasoning(meeting.summary).trim() : undefined;
  if (summary) return summary;
  const kp = meeting.key_points?.[0];
  if (typeof kp === 'string' && kp.trim()) return kp.trim();
  return undefined;
}
