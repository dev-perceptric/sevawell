import { SevawellMark } from '@/components/SevawellMark';

/** The Sevawell mark above an empty state. It floats gently, and settles while the user types. */
export function Mascot({
  resting = false,
  className = 'mb-5',
  testId = 'chat-mascot',
}: {
  resting?: boolean;
  /** Spacing around the mark; the chat empty state's default margin. */
  className?: string;
  testId?: string;
}) {
  return (
    <div aria-hidden="true" data-testid={testId} className={`${className} flex justify-center`}>
      <div className={resting ? 'steno-mascot' : 'steno-mascot steno-mascot-float'}>
        <SevawellMark size={64} />
      </div>
    </div>
  );
}
