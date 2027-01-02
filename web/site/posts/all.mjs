/** The posts, newest first. The first one is shown large on /blog/. */
import notes from './ai-note-taker-for-clinicians.mjs';
import therapists from './ai-scribe-for-therapists.mjs';
import scheduling from './patient-scheduling-software.mjs';

export const TOPICS = { notes: 'AI notes', scheduling: 'Scheduling' };
export const posts = [notes, therapists, scheduling];
