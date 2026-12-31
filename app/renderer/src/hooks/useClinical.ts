import * as React from 'react';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { ipc, type ClinicalStatus, type Result } from '@/lib/ipc';
import { unwrap } from '@/lib/result';

const STATUS_KEY = ['clinical', 'status'] as const;

export function useClinicalStatus() {
  return useQuery({
    queryKey: STATUS_KEY,
    queryFn: async () => unwrap(await ipc().clinical.getStatus()),
    staleTime: Infinity,
  });
}

/** Runs one of the bridge's clinical calls; each answers with the new status. */
export function useClinicalAction<Args extends unknown[]>(
  action: (...args: Args) => Promise<Result<ClinicalStatus>>,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: Args) => unwrap(await action(...args)),
    onSuccess: (status) => {
      const wasLocked = qc.getQueryData<ClinicalStatus>(STATUS_KEY)?.locked;
      qc.setQueryData(STATUS_KEY, status);
      // Everything asked while locked was refused, so it is asked again.
      if (wasLocked && !status.locked) void qc.invalidateQueries();
      else void qc.invalidateQueries({ queryKey: ['clinical', 'log'] });
    },
  });
}

/** Follows the main process, which decides when the app locks. */
export function useClinicalLockEvents() {
  const qc = useQueryClient();
  React.useEffect(
    () => ipc().on.clinicalLockChanged(({ locked }) => {
      if (!locked) return;
      qc.setQueryData<ClinicalStatus>(STATUS_KEY, (s) => (s ? { ...s, locked } : s));
      void qc.invalidateQueries({ queryKey: STATUS_KEY });
    }),
    [qc],
  );
}

export function useStorageSafety() {
  return useQuery({
    queryKey: ['clinical', 'storage'],
    queryFn: async () => unwrap(await ipc().clinical.getStorageSafety()),
    staleTime: 0,
  });
}

export function useAccessLog(summaryFiles: string[]) {
  return useQuery({
    queryKey: ['clinical', 'log', summaryFiles],
    queryFn: async () => unwrap(await ipc().clinical.getAccessLog(summaryFiles)).entries,
    staleTime: 0,
  });
}

/** Resolves at once, or when a locked app is opened again. */
export function whenUnlocked(qc: QueryClient): Promise<void> {
  const locked = () => qc.getQueryData<ClinicalStatus>(STATUS_KEY)?.locked === true;
  if (!locked()) return Promise.resolve();
  return new Promise((resolve) => {
    const stop = qc.getQueryCache().subscribe(() => {
      if (locked()) return;
      stop();
      resolve();
    });
  });
}
