import { sevawell, vendor } from './vendors.mjs';

const tools = [
  vendor('upheal', {
    short: 'is an AI note taker for therapists, best for solo practices.',
    best: 'Solo therapists, including those who see couples and families',
    price: 'Free for typed notes, then $39 a month for unlimited recorded sessions',
    like: 'Couples and family sessions are included in the $39 plan',
    body: `
Upheal is an AI note taker for mental health professionals. It records a session and drafts a progress note, and it includes video calls and treatment plans.

Some therapy tools charge more for couples and family work. Upheal includes individual, couples and family sessions in its $39 plan. The price is the same for any number of sessions, which makes costs predictable for a full caseload.

Recordings are deleted by default. Upheal also states that sessions are not used to train its AI without permission from you and your client.

The free plan has an important limit. It does not record sessions. It creates notes for individual therapy from text, dictation or uploads. To evaluate recording, use the trial of the paid plan.`,
    good: ['Couples and family sessions on the standard paid plan', 'Recordings are deleted by default', 'Built-in video calls with notes', 'Treatment plans that link goals to notes', 'Sessions are not used for AI training without permission'],
    less: ['The free plan does not include recording', 'AI Assistant Pro costs an additional $39 a month'],
    prices: ['**Free:** typed, dictated and uploaded notes for individual therapy', '**AI Notes:** $39 a month, unlimited', '**AI Assistant Pro:** an additional $39 a month', '**Groups:** custom pricing. There is a 30-day money-back guarantee'],
  }),
  vendor('mentalyc', {
    short: 'is an AI note taker for therapists, best for insurance-based practices.',
    best: 'Therapists who bill insurance and need to document goals and medical necessity',
    price: 'Starts at $14.99 a month for 40 notes, billed yearly',
    like: 'Progress notes follow the goals in the treatment plan',
    body: `
Mentalyc is an AI note taker for therapists that drafts progress notes and treatment plans. It is a strong option for practices that bill insurance.

Insurers can question a claim when the note does not connect the session to a treatment goal. Mentalyc includes medical necessity in every note. From the Basic plan up, progress notes also follow the goals in the treatment plan.

Every plan has a monthly note limit. Mini includes 40 notes, which is about nine a week. Basic includes 100, or about 23 a week. A therapist with 30 or more sessions a week needs Pro, which includes 160.

Client type also affects the price. Notes for children, couples and families start on Pro, and group therapy starts on Super. Mentalyc also has a feature called Alliance Genie, which scores the therapeutic relationship after each session.`,
    good: ['Medical necessity in every note, on every plan', 'Notes linked to treatment plan goals from Basic up', 'EMDR, play therapy and psychiatry notes on Pro', 'The BAA is created when you sign up', 'Recordings are deleted once the note is ready'],
    less: ['Every plan has a monthly note limit', 'Couples and family notes require the $59.99 plan. Upheal includes them for $39'],
    prices: ['**Mini:** $14.99 a month for 40 notes', '**Basic:** $29.99 a month for 100 notes and treatment plans', '**Pro:** $59.99 a month for 160 notes, with couples, families and billing codes', '**Super:** $99.99 a month for 330 notes and group therapy', 'All prices are billed yearly. There is a 14-day trial with no card required'],
  }),
  vendor('blueprint', {
    short: 'is an AI assistant for therapists, best for session preparation and letters.',
    best: 'Therapists who need letters and session preparation as well as notes',
    price: '$69 a month with your own records system, or $129 with one included',
    like: 'It drafts school, court and accommodation letters',
    body: `
Blueprint is an AI assistant for therapists that drafts progress notes, letters and summaries. It is sold as an add-on to your current records system or as a full records system.

Therapists write many documents besides progress notes. Blueprint drafts school, court, accommodation and medical necessity letters, along with after-visit and discharge summaries. It also prepares a recap of the last session before the next one.

The $69 plan works beside the records system you already have. The $129 plan includes records, booking, reminders, video calls and insurance billing.

Blueprint is expensive if you only need progress notes. Upheal costs $39 a month for that. Blueprint makes more sense if you will use the letters and session preparation.`,
    good: ['Drafts school, court, accommodation and medical necessity letters', 'Session preparation based on the previous session', 'Available with or without a records system', 'Recordings are permanently deleted after transcription'],
    less: ['More expensive than Upheal if you only need notes', 'The $69 plan requires copying notes into your records system'],
    prices: ['**With your own records system:** $69 a month per person, with five free sessions', '**All-in-one:** $129 a month per person, with a 30-day trial', '**Enterprise:** custom pricing'],
  }),
  vendor('simplepractice', {
    short: 'is a practice management platform with an AI note taker, best for therapists already using it.',
    best: 'Therapists who already use SimplePractice for booking, billing and records',
    price: '$35 a month, plus a SimplePractice plan from $49 a month',
    like: 'Notes are created in the same system as the client record',
    body: `
SimplePractice is a practice management platform for health and wellness professionals. It covers records, billing, booking and video calls. SimplePractice says more than 275,000 practitioners use it.

Its Note Taker add-on writes a progress note from a recorded session or from dictation. It works for video and in-person sessions. Because it is part of SimplePractice, you do not need a second login or copy and paste.

There are two AI add-ons, and they overlap. Note Taker costs $35 a month. Care Aide costs $59 a month and includes Note Taker, a treatment planner and client summaries. With the $49 Starter plan, the total is $84 with Note Taker or $108 with Care Aide.

If you do not use SimplePractice, a dedicated note taker will cost less and is easier to set up.`,
    good: ['Notes are stored with the client record', '30-day free trial of the add-on', 'Works from a recording or from dictation'],
    less: ['Requires a SimplePractice plan, so the lowest total price is $84 a month', 'The two AI add-ons overlap, which makes the pricing harder to understand'],
    prices: ['**Note Taker:** $35 a month', '**Care Aide:** $59 a month for the account owner, including Note Taker', '**SimplePractice plans:** $49, $79 or $99 a month. New accounts had 50% off for three months on January 2, 2027'],
  }),
  vendor('twofold', {
    short: 'is an AI medical scribe, best for unlimited notes and control over transcripts.',
    best: 'Therapists and prescribers who want unlimited notes in one plan',
    price: '$49 a month billed yearly, or $69 month to month',
    like: 'Transcripts can be deleted as soon as the note is written',
    body: `
Twofold is an AI medical scribe for clinicians, including therapists. It drafts progress notes, treatment plans and billing codes, and all of these are included in one plan.

A full transcript of a therapy session is sensitive, and some therapists do not want it stored. Twofold can delete each transcript as soon as the note is written, or after 30 days. You ask its team to turn this on. Twofold also states that recordings are not saved to its storage.

Twofold serves many medical specialties, so it is less focused on therapy than Upheal or Mentalyc. Test it with a typical talk therapy session before you subscribe.`,
    good: ['Optional automatic deletion of transcripts', 'Unlimited notes, treatment plans and codes in one plan', 'BAA included'],
    less: ['Less specialized in therapy than Upheal or Mentalyc', 'Notes must be copied into your records system by hand'],
    prices: ['**Monthly:** $19 for the first month, then $69 a month', '**Yearly:** $588 a year, which is $49 a month', '**Groups:** custom pricing. There is a seven-day trial with no card required'],
  }),
  vendor('carepatron', {
    short: 'is a practice management platform with an AI scribe, best for new practices.',
    best: 'New practices with few clients and a small budget',
    price: 'Free for up to 100 appointments, then $31 a month billed yearly',
    like: 'The free plan includes booking, video calls and an AI scribe',
    body: `
Carepatron is a practice management platform for health professionals. It includes online booking, video calls, client records, payments and an AI scribe.

A new practice often has to pay for several subscriptions before it has regular income. Carepatron’s free plan covers the basic tools for up to 100 appointments.

You will need the Plus plan for text reminders, two-way calendar sync and group notes. Plus costs $31 a month billed yearly.

The AI scribe is one part of a large product. If you only need help with notes, a dedicated tool such as Upheal or Mentalyc is a better fit.`,
    good: ['Free plan with booking, video calls and a scribe', 'States that it covers HIPAA on every plan', 'Booking, records and notes in one product'],
    less: ['Reminders require a paid plan', 'The scribe is less specialized than dedicated therapy tools'],
    prices: ['**Free:** 100 appointments and 1 GB of storage', '**Plus:** $31 a month billed yearly, or $15.50 in the first year with a promotion', '**Advanced:** $39 a month billed yearly, or $19.50 in the first year with a promotion'],
  }),
  vendor('freed', {
    short: 'is an AI medical scribe, best for psychiatrists and other prescribers.',
    best: 'Psychiatrists and prescribers who do medication visits',
    price: 'Starts at $39 a month for 40 notes, or $79 for unlimited notes',
    like: 'It learns your note format from your edits',
    body: `
Freed is an AI medical scribe that records a visit and writes the note in your preferred format. It is built for medical visits, which makes it a better fit for prescribers than for talk therapists.

Medication visits are short and need consistent details, such as the dose, side effects, plan and code. Freed learns the order and style you use from your edits.

Diagnosis codes and one-click transfer to a browser-based records system are only on the Premier plan, which costs $119 a month or $104 billed yearly.

If you mainly provide talk therapy, Upheal or Mentalyc is a better choice.`,
    good: ['Learns your format from your edits', 'Codes, letters and records-system push on Premier', 'Core is free for residents and students'],
    less: ['Not designed specifically for talk therapy', 'The features most useful to prescribers are on the most expensive plan'],
    prices: ['**Starter:** $39 a month for 40 notes', '**Core:** $79 a month for unlimited notes', '**Premier:** $119 a month, or $104 a month billed yearly'],
  }),
  sevawell({
    short: 'is an AI note taker and scheduling tool for clinicians, made by us. It is not ready for real clients yet.',
    best: 'Therapists who want notes that do not describe mood or behavior unless it was stated',
    price: 'Free demo. No price has been set for clinical use',
    like: 'It keeps the client’s own words as quotes',
    body: `
Sevawell is an AI note taker and scheduling tool for clinicians. It records a session, creates a transcript and drafts a progress note for you to review. For therapists, it is designed for individual practice.

Sevawell is our product. It is in early access and **it is not ready for real clients yet**. It still needs an outside security check, signed health-privacy agreements and a review of its templates by practicing clinicians. If you need a tool now, choose one of the seven above.

The sections below list common problems with therapy notes and what Sevawell does about each one. The examples use Priya, a made-up client in [the demo](/demo/).`,
    more: [
      { kind: 'pains', items: [
        { pain: 'AI notes can describe a mood nobody mentioned',
          text: `**The problem:** An AI scribe can write “client appeared anxious” even though it only has the audio. An incorrect observation can stay in a client’s record.

**What Sevawell does:** It is instructed not to describe mood, behavior or movement unless someone said it or you typed it in your own notes. The same rule applies to risk, impressions and diagnosis. If the template asks for something that was not mentioned, the heading stays and says “Not documented”.` },
        { pain: 'Summaries can lose the client’s own words',
          text: `**The problem:** A general summary such as “client reports benefit from CBT techniques” removes details that are useful in the next session.

**What Sevawell does:** It keeps important statements as quotes. Priya’s note says: “Used the thought record three times and said it ‘did slow things down’.”

It also records the specific details she gave. She is sleeping about six hours, up from four and a half. Her worry is still worst on Sundays. The plan is to keep the 6:30 wake time and add one enjoyable activity on Sunday evening.`,
          image: { src: '/app-shots/mental-note.webp', width: 1200, height: 1080, alt: 'Priya’s progress note in Sevawell, which says she used the thought record three times and said it “did slow things down”.' } },
        { pain: 'Taking notes during a session is distracting',
          text: `**The problem:** Writing full sentences during a session takes attention away from the client.

**What Sevawell does:** It has a space for short typed notes above the live transcript. Sevawell uses both your notes and the conversation to write the draft, so a few words are enough.

For video sessions, you can record the browser tab that your call is in together with your microphone. This works in Chrome and Edge.`,
          image: { src: '/app-shots/own-notes.webp', width: 1200, height: 1400, alt: 'A clinician’s own typed notes in Sevawell, above the transcript of the session.' } },
        { pain: 'Reviewing earlier sessions takes time',
          text: `**The problem:** To prepare for session 12, you may need details from session 4.

**What Sevawell does:** You can ask a question across your saved sessions, such as “When did her sleep start to improve?” The answer includes quotes copied from the transcripts by code, so they are not rewritten by the AI. If two sessions disagree, Sevawell shows both with their dates.` },
        { pain: 'Follow-up emails can expose private information',
          text: `**The problem:** Other people may see a client’s email or phone notifications.

**What Sevawell does:** It drafts a follow-up email with a subject line that does not mention health. It lists the agreed next steps in plain language. It leaves out your private impressions and any sensitive details the next steps do not need. The client’s name is left blank for you to complete.

Sevawell does not send the email. You review it and send it from your own account.` },
        { pain: 'Clients ask who can access their recording',
          text: `**The problem:** You need a clear answer before a client can agree to recording.

**What Sevawell does:** The audio is sent to AssemblyAI for transcription, and we ask AssemblyAI to delete it afterwards. Our server does not keep the recording. Your browser keeps an encrypted copy until the words are saved, in case of a crash.

Notes and transcripts are encrypted in your account, and other accounts cannot open them. An activity list shows when a note was opened, changed or deleted. You can turn on a second sign-in step with an authenticator app. You can also download all your notes or delete your account.

Notes are drafted by Claude, made by Anthropic, which may keep the text for up to 30 days. The agreements needed for real clients are not signed yet with either company.` },
      ] },
      { kind: 'note', title: 'What Sevawell does not do yet', text: `
- It cannot be used with real clients. Use it for role play only.
- It does not track progress against a treatment plan over several sessions. Mentalyc does this.
- It does not suggest billing codes.
- It does not connect to records systems. You copy and paste the note.` },
    ],
    good: ['Keeps the client’s own words as quotes', 'Does not describe a mood that nobody mentioned', 'Answers about past sessions include exact quotes', 'Does not create voiceprints', 'The demo does not require an account'],
    less: ['Not ready for real clients', 'Not suitable for insurance-based practices that need goal tracking', 'No integration with records systems'],
    prices: ['**Demo:** free, with no account required', '**Clinical use:** not available yet, and no price has been set'],
  }),
];

export default {
  slug: 'ai-scribe-for-therapists',
  topic: 'notes',
  tag: '8 tools',
  date: '2027-01-04',
  title: '8 Best AI Scribes for Therapists in 2027',
  description: 'A comparison of eight AI scribes for therapists, including Upheal, Mentalyc and Blueprint, with pricing, session limits, privacy, pros and cons.',
  dek: 'A comparison of eight AI scribes for solo, group and insurance-based therapy practices, with pricing, limits and privacy details.',
  cover: { alt: 'Line drawing of two armchairs facing each other, with a clipboard on one side and a padlock on the other.', tint: 'lilac', figures: [['clipboard', 258, 322, 430], ['padlock', 966, 330, 370], ['chairs', 610, 318, 570, true]] },
  body: [
    `
Therapists often write progress notes after a full day of sessions. The notes need to be accurate, support billing where insurance is involved and protect the client’s privacy.

AI scribes reduce this work by drafting a note from a session or a dictated summary. Therapy has specific requirements, however. A tool that works well for a medical visit may not handle couples sessions, treatment goals or sensitive transcripts well.

This guide compares eight AI scribes for therapists. For each one, we cover what it is, who it is for, its pros and cons, and its pricing.`,
    { kind: 'note', title: 'How we made this list', text: 'Sevawell is our product, and it is number eight on this list. It is in early access and **not ready for real clients yet**. We have not used the other seven tools with clients. Our reviews of them are based on their websites, pricing pages and privacy pages, read on January 2, 2027.' },
    `
## What is an AI scribe for therapists?

An AI scribe for therapists is software that listens to a session, or to your dictated summary, and drafts a progress note. Most support common formats such as SOAP (subjective, objective, assessment, plan) and DAP (data, assessment, plan). You review, edit and sign the note.

AI scribes are intended for progress notes, which are part of the client’s record. Psychotherapy notes are the private notes you keep separately, and they have [extra protection under HIPAA](https://www.hhs.gov/hipaa/for-professionals/faq/2088/does-hipaa-provide-extra-protections-mental-health-information-compared-other-health.html). We recommend keeping them out of these tools.

## What to look for in an AI scribe for therapy

- **Observations:** The tool should not describe mood, eye contact or posture unless someone stated it. Test this before you subscribe.
- **Client quotes:** Check whether the note keeps important statements in the client’s own words.
- **Recordings and transcripts:** These are stored separately. Some tools delete the recording but keep the transcript.
- **Client types:** Couples, children and groups may require a higher plan.
- **Session limits:** Compare the monthly limit with your weekly caseload.
- **An option without recording:** Some clients will not agree to be recorded. Check that you can dictate a summary instead.

## 8 best AI scribes for therapists in 2027

Here are the best AI scribes for therapists:`,
    { kind: 'quick', tools: null },
    'Each tool is reviewed in more detail below.',
    ...tools,
    '## Comparison of AI scribes for therapists',
    { kind: 'table', label: 'The eight scribes compared', head: ['Tool', 'Best for', 'Price a month', 'Couples and families', 'Recordings'], rows: [
      ['Upheal', 'Solo practices', '$39', 'Yes', 'Deleted by default'],
      ['Mentalyc', 'Insurance-based practices', '$14.99 to $99.99, billed yearly', 'From $59.99', 'Deleted once the note is ready'],
      ['Blueprint', 'Preparation and letters', '$69 or $129', 'Not stated', 'Deleted after transcription'],
      ['SimplePractice', 'Existing users', '$84 with Starter', 'Not stated', 'Not stated'],
      ['Twofold', 'One simple plan', '$49 billed yearly', 'Not stated', 'Not saved to its storage'],
      ['Carepatron', 'New practices', 'Free, then $31 billed yearly', 'Group notes on Plus', 'Not stated'],
      ['Freed', 'Prescribers', '$39, or $79 for unlimited', 'Not stated', 'States it does not store them'],
      ['Sevawell', 'Role play only', 'Free demo', 'Speakers named by hand', 'Not kept on our server'],
    ] },
    `
“Not stated” means we could not find a clear answer on the company’s website. Ask the company before you record a session.

## Which AI scribe should you choose?

- **Solo practice, private pay:** [Upheal](#upheal) is the best starting point. It includes unlimited sessions, couples and families for $39 a month.
- **Insurance-based practice:** [Mentalyc](#mentalyc) is the best fit, because it links notes to treatment goals. Check the monthly limit.
- **Group practice:** Ask [Upheal](#upheal) and [Blueprint](#blueprint) for a quote. Ask what happens to the notes when a clinician leaves.
- **Existing SimplePractice user:** Try the [SimplePractice Note Taker](#simplepractice) for 30 days first.
- **Prescriber:** Compare [Freed](#freed) and [Twofold](#twofold).
- **New practice with a small budget:** [Carepatron](#carepatron) is free for up to 100 appointments.

[Sevawell](#sevawell) is not available for clinical use yet.

## How to ask a client for permission

Explain what the tool does, what happens to the recording and that the client can refuse. For example:

> “I would like to use a tool that listens to our session and drafts my notes. I review everything it writes. The recording is deleted afterwards. You can say no, and it will not affect our work together.”

Only say that the recording is deleted if that is true for the tool you use. Add the same information and the name of the company to your consent form. Clients can change their mind, so have a way to write notes without recording.

For tools outside mental health, see our guide to [AI note takers for clinicians](/blog/ai-note-taker-for-clinicians/). For booking, see our guide to [patient scheduling software](/blog/patient-scheduling-software/).

## Frequently asked questions`,
    { kind: 'faq', items: [
      ['Is it ethical to use an AI scribe in therapy?', 'It can be, if the client is informed and agrees, you review every note, and the company has signed a business associate agreement (BAA) with you where one is required. Your licensing board or professional body may have its own guidance.'],
      ['Do I have to record the session?', 'No. Upheal, Mentalyc, Blueprint and SimplePractice can create a note from a dictated summary.'],
      ['Which AI scribe is best for couples therapy?', 'Upheal is the best-value option on this list, because its $39 plan includes couples and families. Mentalyc supports them from its Pro plan, which costs $59.99 a month billed yearly.'],
      ['Can a client ask to see the note?', 'In the US, clients generally have a right to see their records, and progress notes are part of those records.'],
      ['Can I use Sevawell with clients?', 'Not yet. Sevawell still needs an outside security check and signed privacy agreements. You can read a made-up therapy session in [the demo](/demo/).'],
    ] },
  ].map((part) => (part.kind === 'quick' ? { ...part, tools } : part)),
};
