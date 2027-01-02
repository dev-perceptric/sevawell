/** Online booking, the way web/server/scheduling.py keeps it. */
export interface BookingPage {
  on: boolean;
  name: string;
  intro: string;
  timezone: string;
  calendar: 'google' | 'outlook';
  types: Array<{ id: string; name: string; minutes: number; video: boolean }>;
  /** 0 is Sunday. */
  hours: Array<{ day: number; start: string; end: string }>;
  /** Hours. */
  notice: number;
  days: number;
  /** Minutes. */
  gap: number;
}
export interface Booking { page: BookingPage | null; link: string; calendars: Array<'google' | 'outlook'> }

/** One thing in a note that the visit doesn't back up, or that the note leaves out. */
export interface Finding { kind: 'not_in_session' | 'different' | 'left_out'; note_says: string; session_says: string; explanation: string }

export interface ServerHealth {
  problems: string[];
  alerts: boolean;
  version: string;
  /** Seconds, as the server counts them. */
  backups: { on: boolean; made: number | null; checked: number | null };
}

/** What app/web/start.js puts on the page when the interface runs in a browser. */
export interface WebAccount {
  mode: 'account';
  me: {
    accounts: boolean; codes: boolean; owner: boolean; calendar: { on: boolean; owner: boolean }; runs: boolean; user: { id: string; name: string; email: string }; notes: boolean; speech: boolean;
  };
  micLevel: () => number;
  /** Something would be lost if this window closed now. */
  readonly busy: boolean;
  signOut: () => Promise<void>;
  changePassword: (current: string, password: string) => Promise<unknown>;
  /** The owner tests a Claritia key, then types the code it sent to turn sign-in codes on. */
  tryCodesKey: (key: string, invite: string) => Promise<unknown>;
  useCodesKey: (code: string) => Promise<unknown>;
  /** The owner connects Zernio, so that people can see their calendar. */
  useCalendarKey: (key: string, invite: string) => Promise<unknown>;
  booking: () => Promise<Booking>;
  saveBooking: (page: BookingPage) => Promise<Booking>;
  /** This browser can share the sound of a tab. */
  canRecordCalls: boolean;
  recordCallNext: (on: boolean) => void;
  speakersIn: (note: { diarised_text?: string }) => string[];
  nameSpeakers: (summaryFile: string, names: Record<string, string>) => Promise<void>;
  followUp: (summaryFile: string) => Promise<{ subject: string; body: string }>;
  sign: (summaryFile: string, report: string, content: string, name: string) => Promise<void>;
  addAddendum: (summaryFile: string, report: string, text: string, name: string) => Promise<void>;
  check: (summaryFile: string, report: string) => Promise<Finding[]>;
  /** A code from an app on the phone, after the first step of signing in. */
  second: {
    state: () => Promise<{ on: boolean; spare: number }>;
    start: () => Promise<{ secret: string; picture: string }>;
    turnOn: (code: string) => Promise<string[]>;
    turnOff: (code: string) => Promise<unknown>;
  };
  health: () => Promise<ServerHealth>;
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
