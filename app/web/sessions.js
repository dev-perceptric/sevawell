/** The sample clinic. Every person and every number here is made up. */

export const FOLDERS = [
  { id: 'f-primary', name: 'Primary care', color: '#1f7a68', icon: 'stethoscope', order: 0 },
  { id: 'f-physio', name: 'Physiotherapy', color: '#c2603e', icon: 'activity', order: 1 },
  { id: 'f-mental', name: 'Mental health', color: '#6a5db3', icon: 'heart', order: 2 },
  { id: 'f-speech', name: 'Speech therapy', color: '#3f6ea8', icon: 'message-circle', order: 3 },
];

const NOTICE = '\n\n---\n\n*AI draft. A clinician must check it against the session before it is signed or shared.*';
/** A time some days ago, or right now when no hour is given. */
export const ago = (days, hour, minute) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  if (hour !== undefined) d.setHours(hour, minute, 0, 0);
  return d.toISOString();
};

/** A transcript line per turn, twelve seconds apart, in the format the app saves. */
const spoken = (turns) => turns.map(([who, text], i) => {
  const at = 6 + i * 12;
  return `[${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}] [${who}] ${text}`;
}).join('\n');

export function session({ id, name, when, minutes, folder, people, summary, points, actions, turns, reports }) {
  return {
    session_info: {
      name, summary_file: `${id}_summary.md`, processed_at: when, updated_at: when,
      duration_seconds: minutes * 60, transcription_failed: false, folders: [folder],
    },
    folders: [folder],
    transcript: turns.map(([, text]) => text).join(' '),
    diarised_text: spoken(turns),
    is_diarised: true,
    participants: people,
    summary, key_points: points, action_items: actions, discussion_areas: [],
    reports: reports.map(([template_id, template_name, content], i) => ({
      id: `${id}-${i}`, template_id, template_name, model: 'Sample', content: content + NOTICE, created_at: when,
    })),
    active_report: `${id}-0`,
  };
}

export const sessions = () => [
  session({
    id: 'daniel-blood-pressure', name: 'Daniel R., blood pressure review', when: ago(0, 9, 40), minutes: 14, folder: 'f-primary',
    people: ['Clinician', 'Daniel'],
    summary: 'Blood pressure is better at home but still above target in clinic. The amlodipine dose goes up, with bloods this week and a review in four weeks.',
    points: ['Home readings average 138/86 over two weeks.', 'Clinic reading today 146/90.', 'Ankle swelling in the evenings, mild.'],
    actions: ['Increase amlodipine from 5 mg to 10 mg daily.', 'Book kidney function and electrolytes this week.', 'Review in four weeks with home readings.'],
    turns: [
      ['You', 'Morning Daniel. How have the home readings been?'],
      ['Daniel', 'Better. I wrote them all down. The average over the two weeks was 138 over 86.'],
      ['You', 'That is a real improvement. Any headaches, dizziness or chest pain?'],
      ['Daniel', 'No, none of that. My ankles get a bit puffy in the evening, but it is gone by morning.'],
      ['You', 'Thank you, that is useful. It can happen with amlodipine. Let me check you now. That is 146 over 90 today.'],
      ['Daniel', 'Higher than at home, then.'],
      ['You', 'A little, and still above where I want it. I would like to go from 5 milligrams of amlodipine to 10, once a day.'],
      ['Daniel', 'Okay. Is it the same time of day?'],
      ['You', 'Same time. If the swelling gets worse or does not settle overnight, call us. And please have a blood test this week, for kidney function and electrolytes.'],
      ['Daniel', 'I have been walking too. Half an hour, most days.'],
      ['You', 'Keep that up. We were going to talk about cholesterol, but we will leave that for next time. See you in four weeks, and bring your readings.'],
    ],
    reports: [
      ['soap-note', 'Visit Note (SOAP)', `## Subjective

- Home blood pressure readings average **138/86** over two weeks.
- No headaches, dizziness or chest pain.
- Mild ankle swelling in the evenings, gone by morning.
- Walking for half an hour on most days.

## Objective

- Blood pressure in clinic today: **146/90**.

## Assessment

- Improved, but still above target.
- Clinician noted that ankle swelling can happen with amlodipine.

## Plan

- Increase amlodipine from 5 mg to 10 mg, once a day, same time.
- Blood test this week for kidney function and electrolytes.
- Call if the swelling gets worse or does not settle overnight.
- Cholesterol was not discussed today. Planned for next visit.
- Review in four weeks with home readings.`],
      ['patient-instructions', 'Patient Instructions', `## What We Talked About

Your blood pressure is coming down, and your walking is helping. It is still a little higher than we want, so we are changing your tablet.

## What to Do at Home

1. Take **10 mg of amlodipine** once a day, at the same time as before.
2. Have your blood test this week.
3. Keep writing down your blood pressure readings.
4. Keep walking for half an hour on most days.

## When to Get Help

Call us if your ankle swelling gets worse, or if it has not gone by the morning.

## Next Visit

In four weeks. Please bring your readings.`],
    ],
  }),
  session({
    id: 'amara-knee', name: 'Amara O., knee rehab week 6', when: ago(0, 8, 30), minutes: 31, folder: 'f-physio',
    people: ['Clinician', 'Amara'],
    summary: 'Six weeks after knee surgery, bending has improved to 118 degrees and stairs are easier. Single-leg work starts this week.',
    points: ['Knee bend 118 degrees, up from 104 two weeks ago.', 'Pain 2 out of 10 on stairs.', 'Exercises done five days out of seven.'],
    actions: ['Add single-leg sit to stand, three sets of eight.', 'Hold off running until the week 10 review.', 'See again in two weeks.'],
    turns: [
      ['You', 'Six weeks already. How are the stairs?'],
      ['Amara', 'So much easier. Maybe a two out of ten for pain, only going down.'],
      ['You', 'And the exercises?'],
      ['Amara', 'Five days out of seven. I skipped the weekend.'],
      ['You', 'Five is good. Let us measure the bend. That is 118 degrees. Two weeks ago it was 104.'],
      ['Amara', 'Can I start running?'],
      ['You', 'Not yet. We will look at that at your week 10 review. Today we add a single-leg sit to stand, three sets of eight.'],
    ],
    reports: [['progress-note', 'Progress Note', `## Since Last Visit

- Stairs are easier. Pain is 2/10, only going down.
- Exercises done five days out of seven.

## Today's Session

- Knee bend: **118°**. Two weeks ago: 104°.
- Single-leg sit to stand introduced.

## Progress Toward Goals

- **Stairs:** improving.
- **Return to running:** not started. To be looked at in the week 10 review.

## Plan

- Single-leg sit to stand, three sets of eight.
- No running until the week 10 review.
- See again in two weeks.`]],
  }),
  session({
    id: 'priya-sleep', name: 'Priya S., therapy session 4', when: ago(1, 15, 0), minutes: 50, folder: 'f-mental',
    people: ['Clinician', 'Priya'],
    summary: 'Sleep is improving with a fixed wake time. Worry about work still peaks on Sunday evenings, and the thought record is helping.',
    points: ['Sleeping about six hours, up from four and a half.', 'Used the thought record three times.', 'Sunday evenings remain hardest.'],
    actions: ['Keep the 6:30 wake time.', 'Plan one enjoyable activity for Sunday evening.', 'Bring the thought record next week.'],
    turns: [
      ['You', 'How has sleep been since we set the wake time?'],
      ['Priya', 'About six hours now. It was four and a half.'],
      ['You', 'And the worry?'],
      ['Priya', 'Sundays are still the worst. I used the thought record three times, and it did slow things down.'],
      ['You', 'Let us keep the 6:30 wake time, and plan one thing you enjoy for Sunday evening.'],
    ],
    reports: [['progress-note', 'Progress Note', `## Since Last Visit

- Sleeping about six hours, up from four and a half.
- Worry is still worst on Sundays.
- Used the thought record three times and said it "did slow things down".

## Today's Session

- Reviewed the wake time and the thought record.

## Progress Toward Goals

- **Sleep:** improving, as reported.
- **Worry about work:** ongoing.

## Plan

- Keep the 6:30 wake time.
- Plan one enjoyable activity for Sunday evening.
- Bring the thought record next week.`]],
  }),
  session({
    id: 'helen-referral', name: 'Helen T., shoulder pain', when: ago(2, 11, 20), minutes: 18, folder: 'f-primary',
    people: ['Clinician', 'Helen'],
    summary: 'Three months of right shoulder pain that has not settled with exercises. Referred to orthopaedics, with an ultrasound first.',
    points: ['Pain for three months, worse at night.', 'Cannot lift the arm above shoulder height.', 'Six weeks of physiotherapy with little change.'],
    actions: ['Request a right shoulder ultrasound.', 'Send the referral letter to orthopaedics.'],
    turns: [
      ['You', 'Tell me about the shoulder.'],
      ['Helen', 'It is the right one. Three months now, and worse at night. I did six weeks of physio and it barely changed.'],
      ['You', 'Lift it for me. So it stops at shoulder height.'],
      ['Helen', 'That is as far as it goes.'],
      ['You', 'I will ask for an ultrasound and refer you to orthopaedics.'],
    ],
    reports: [['referral-letter', 'Referral Letter', `## Reason for Referral

Right shoulder pain for three months that has not settled with physiotherapy.

## Relevant History

The pain is worse at night. Helen has completed six weeks of physiotherapy and reports that it "barely changed".

## Findings

She cannot lift her right arm above shoulder height.

## Current Treatment

Not documented.

## Request

Please assess her right shoulder. An ultrasound has been requested.`]],
  }),
  session({
    id: 'maya-r-sounds', name: 'Maya, age 7, R sounds', when: ago(3, 14, 0), minutes: 28, folder: 'f-speech',
    people: ['Clinician', 'Maya', 'Mum'],
    summary: 'Single words with R are getting strong at 16 out of 20. Sentences are still hard at 5 out of 10.',
    points: ['R at the start of words: 16/20, up from 12/20.', 'R in sentences: 5/10 with a spoken model.', 'Home practice on four nights out of seven.'],
    actions: ['Same picture cards, five nights this week.', 'Add two short sentences a night.', 'Start R at the end of words next week.'],
    turns: [
      ['You', 'How did the home practice go?'],
      ['Mum', 'Four nights out of seven. She got a bit fed up on Thursday.'],
      ['You', 'Four is great. Maya, let us warm up with rabbit.'],
      ['Maya', 'Rabbit. Red. Rocket.'],
      ['You', 'Lovely. That is sixteen out of twenty. Last week it was twelve. In sentences you had five out of ten, and I said each one first.'],
    ],
    reports: [['slp-session-note', 'Speech Therapy Session (SOAP)', `## Subjective

- Home practice on four nights out of seven. "She got a bit fed up on Thursday."

## Objective

- **R at the start of words:** 16/20. Last week: 12/20.
- **R in sentences:** 5/10, with a spoken model before each one.

## Assessment

- Not documented.

## Plan

- Not documented.`]],
  }),
  session({
    id: 'george-new-patient', name: 'George M., new patient', when: ago(5, 10, 0), minutes: 35, folder: 'f-primary',
    people: ['Clinician', 'George', 'Ruth'],
    summary: 'First visit for tiredness over two months. Bloods requested, and a review once the results are back.',
    points: ['Tired for two months.', 'Penicillin allergy.', 'Sleeps seven hours but wakes unrefreshed.'],
    actions: ['Request full blood count, thyroid and iron studies.', 'Record the penicillin allergy.', 'Review when results are back.'],
    turns: [
      ['You', 'Welcome, George. What brings you in?'],
      ['George', 'I have been tired for about two months. I sleep seven hours and wake up as if I had not.'],
      ['You', 'Any allergies?'],
      ['George', 'Penicillin.'],
      ['You', 'I will ask for a full blood count, thyroid and iron studies, and we will meet when they are back.'],
    ],
    reports: [['initial-assessment', 'Initial Assessment', `## Reason for Visit

Tiredness for about two months.

## History

- Sleeps seven hours and wakes unrefreshed.
- **Allergy:** penicillin.
- Medication and family history: not documented.

## Findings

Not documented.

## Clinical Impression

Not documented.

## Goals and Plan

- Full blood count, thyroid and iron studies.
- Review when the results are back.`]],
  }),
];
