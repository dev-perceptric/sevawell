/** What app/web/start.js puts on the page when the interface runs in a browser. */
export interface WebAccount {
  mode: 'account';
  me: { accounts: boolean; codes: boolean; owner: boolean; user: { id: string; name: string; email: string }; notes: boolean; speech: boolean };
  micLevel: () => number;
  /** Something would be lost if this window closed now. */
  readonly busy: boolean;
  signOut: () => Promise<void>;
  changePassword: (current: string, password: string) => Promise<unknown>;
  /** The owner tests a Claritia key, then types the code it sent to turn sign-in codes on. */
  tryCodesKey: (key: string, invite: string) => Promise<unknown>;
  useCodesKey: (code: string) => Promise<unknown>;
  /** The password, or the email of somebody who signs in with a code. */
  deleteAccount: (proof: string) => Promise<void>;
  access: () => Promise<Array<{ at: number; action: string; record: string; address: string }>>;
  exportAll: () => Promise<void>;
}

declare global {
  interface Window {
    sevawell?: WebAccount | { mode: 'demo' };
  }
}

/** The signed-in person's account, or null in the demo and in the desktop app. */
export const webAccount = (): WebAccount | null =>
  typeof window !== 'undefined' && window.sevawell?.mode === 'account' ? window.sevawell : null;
