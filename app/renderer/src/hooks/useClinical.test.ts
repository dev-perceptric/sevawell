import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { whenUnlocked } from './useClinical';

describe('whenUnlocked', () => {
  it('goes on at once while open, and waits for the unlock while locked', async () => {
    const qc = new QueryClient();
    await whenUnlocked(qc);

    qc.setQueryData(['clinical', 'status'], { locked: true });
    let done = false;
    const waiting = whenUnlocked(qc).then(() => { done = true; });
    qc.setQueryData(['other'], 1);
    await Promise.resolve();
    expect(done).toBe(false);
    qc.setQueryData(['clinical', 'status'], { locked: false });
    await waiting;
    expect(done).toBe(true);
  });
});
