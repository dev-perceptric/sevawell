import { sevawell, vendor } from './vendors.mjs';

const tools = [
  vendor('heidi', {
    short: 'is an AI medical scribe, best for trying a scribe without paying first.',
    best: 'Clinicians who want to try an AI scribe on real workloads for free',
    price: 'Free for one person, then $110 a month billed yearly',
    like: 'The free plan includes unlimited transcription',
    body: `
Heidi is an AI medical scribe that listens to a visit and drafts a clinical note from it. It runs in the browser and has a Mac app.

The main reason to consider Heidi is the free plan. Many scribes limit free users to a small number of notes, which makes it hard to judge the tool. Heidi’s free plan gives one clinician unlimited transcription with standard templates, so you can test it over several weeks.

The free plan limits the other features. Dictation, questions to the AI, advanced templates and sharing each have a usage allowance. If you need custom templates for many visit types, you will probably need a paid plan.

Heidi also offers AI agents, forms and correspondence. This is useful if you want one product for several admin tasks, but it makes the product larger than a simple note taker.`,
    good: ['Unlimited transcription on the free plan', 'A business associate agreement (BAA) is available to every covered entity', 'Works in the browser and as a Mac app', 'Team plans and records-system integrations are available'],
    less: ['Dictation, advanced templates and sharing are limited on the free plan', 'Records-system integration requires the Teams plan, which has no public price', 'The first paid plan costs more than Freed Core or Twofold'],
    prices: ['**Free:** one seat, unlimited transcription, standard templates and limited extras', '**Standard:** $110 a month, billed yearly ($150 month to month)', '**Max:** $299 a month, billed yearly, with more AI usage', '**Teams:** custom pricing'],
  }),
  vendor('freed', {
    short: 'is an AI medical scribe, best for solo clinicians and small clinics.',
    best: 'Solo clinicians who use a browser-based records system',
    price: 'Starts at $39 a month for 40 notes, or $79 for unlimited notes',
    like: 'It learns your note format from the edits you make',
    body: `
Freed is an AI medical scribe that records a visit and writes the note in your preferred format. It is designed for individual clinicians and small clinics.

Setting up templates takes time, and many clinicians do not want to do it. Freed reduces this work by learning from your edits. You correct a note, ask Freed to learn your style, and it applies that style to later notes.

Check the plan limits before you choose. The Starter plan includes 40 notes a month, which is about two per working day. Most full-time clinicians will need Core, which has unlimited notes.

The Premier plan can send a finished note to a browser-based records system in one click. It also includes billing codes and patient letters. If you currently copy and paste every note, this is the plan to compare.`,
    good: ['Learns your format from your edits', 'Seven-day free trial with no card required', 'Core is free for residents and students', 'States that it does not store patient recordings'],
    less: ['The Starter plan is too small for most full-time clinicians', 'Sending notes to your records system requires Premier', 'Billing codes are also limited to Premier'],
    prices: ['**Starter:** $39 a month for 40 notes', '**Core:** $79 a month for unlimited notes and a template builder', '**Premier:** $119 a month, or $104 a month billed yearly, with codes, letters and records-system push', '**Groups:** custom pricing'],
  }),
  vendor('twofold', {
    short: 'is an AI medical scribe, best for getting every feature in one plan.',
    best: 'Clinicians who want unlimited notes and simple pricing',
    price: '$19 for the first month, then $69, or $49 a month billed yearly',
    like: 'All features and the BAA are included in one plan',
    body: `
Twofold is an AI medical scribe that drafts notes, treatment plans and billing codes from a visit. It has one plan for individual clinicians, and that plan includes unlimited notes and a BAA.

Twofold is a good option if data retention is a concern. Its [security page](https://www.trytwofold.com/security) states that recordings are not saved to its storage. Notes and transcripts stay until you delete them. You can also ask for transcripts to be deleted as soon as the note is written, or after 30 days.

The main limitation is how notes reach your records system. You copy and paste them. This works with any system, but it adds a manual step to every visit.`,
    good: ['One plan with unlimited notes, codes and treatment plans', 'BAA included', 'Clear retention policy for recordings and transcripts', 'Seven-day free trial with no card required'],
    less: ['Notes must be copied into your records system by hand', 'The $49 price requires paying $588 for the year up front'],
    prices: ['**Monthly:** $19 for the first month, then $69 a month', '**Yearly:** $588 a year, which is $49 a month', '**Groups:** custom pricing'],
  }),
  vendor('nabla', {
    short: 'is an AI assistant for clinicians, best for organizations that need published evidence.',
    best: 'Clinics and hospitals that need published evidence before buying',
    price: 'Custom pricing, not published. A free trial option is available',
    like: 'It was tested in a randomized trial',
    body: `
Nabla is an AI assistant for clinicians that drafts notes, supports dictation and suggests visit and diagnosis codes. It works inside Epic and other large records systems, and it has web, phone and Chrome apps.

Many AI scribes claim large time savings without published evidence. Nabla was part of a [randomized trial at UCLA](https://www.uclahealth.org/news/release/ucla-study-finds-ai-scribes-may-reduce-documentation-time) with 238 physicians. They used Nabla, Microsoft’s DAX Copilot or their usual process. With Nabla, the average time spent on each note fell by 41 seconds, from 4 minutes 30 seconds to 3 minutes 49 seconds. In the comparison group it fell by 18 seconds.

This is a modest improvement. The trial also found that AI-written notes occasionally contained clinically significant errors, mostly omissions and incorrect pronouns. Clinicians still need to review every note.`,
    good: ['Evidence from a randomized trial, published in NEJM AI', 'Dictation inside Epic and other large records systems', 'Organizations can set their own retention period', 'Available on the web, phones and Chrome'],
    less: ['No public pricing', 'The product and buying process are aimed mainly at larger organizations', 'The measured time saving per note was small'],
    prices: ['**Free:** the website offers a free way to try it, but does not state the limits', '**Paid:** custom pricing'],
  }),
  vendor('suki', {
    short: 'is an AI assistant for clinicians, best for orders and codes inside a large records system.',
    best: 'Medical groups on Epic, Oracle Health, athenahealth or MEDITECH',
    price: 'Custom pricing, not published',
    like: 'It prepares orders from the conversation for you to approve',
    body: `
Suki is an AI assistant for clinicians that drafts notes, prepares orders and suggests codes inside a large records system. It integrates with Epic, Oracle Health, athenahealth and MEDITECH.

Documentation is only part of the work after a visit. Orders also have to be entered. Suki identifies orders that were mentioned in the conversation and prepares them in the records system. You review and approve each one.

Suki can also combine several recordings for the same patient into one note. This helps when a visit is interrupted, for example by imaging. It produces patient instructions in 80 languages at a fifth-grade reading level.

Suki is less suitable for a small private practice. It is designed for organizations that use one of these four systems and can manage a rollout.`,
    good: ['Prepares orders from the conversation', 'Integrates with four large records systems', 'Patient instructions in 80 languages', 'Combines several recordings into one note'],
    less: ['No public pricing', 'You need to contact sales to start', 'More complex than most small practices need'],
    prices: ['**All plans:** custom pricing'],
  }),
  vendor('abridge', {
    short: 'is an enterprise AI documentation platform, best for hospitals and health systems.',
    best: 'Hospitals and health systems with hundreds of clinicians',
    price: 'Custom pricing, not published',
    like: 'It has been used in large hospital rollouts',
    body: `
Abridge is an enterprise AI platform that turns patient conversations into clinical notes. It is sold to hospitals and health systems, not to individual clinicians.

Large organizations need a scribe that works across many departments. Abridge says more than 300 health systems use it. Its customer stories include Geisinger, which expanded to more than 1,000 clinicians, and an organization that uses it across 22 pediatric specialties.

You cannot sign up for Abridge on your own. If you work for a health system, ask your informatics team whether it already has Abridge or plans to buy it before you pay for another scribe.`,
    good: ['Used by more than 300 health systems, according to Abridge', 'Published customer stories from large organizations', 'Supports a wide range of specialties'],
    less: ['Not available to individual clinicians', 'No public pricing or free trial'],
    prices: ['**All plans:** custom pricing'],
  }),
  vendor('jane', {
    short: 'is a practice management platform with an AI scribe, best for allied health clinics already on Jane.',
    best: 'Physiotherapists, chiropractors, massage therapists and dietitians who use Jane',
    price: '$15 a month per practitioner, plus a Jane plan from $59 a month',
    like: 'The note is drafted inside the client’s chart',
    body: `
Jane is a practice management platform for health and wellness clinics. It covers booking, charting and billing, and it offers an AI scribe as an add-on.

With a separate scribe, you have to copy each note into the chart. Jane’s scribe starts from the client’s chart and places the draft there, so this step is not needed. You can record the session or dictate a summary afterwards.

The scribe costs $15 a month per practitioner for unlimited notes, which is the lowest add-on price in this guide. Every Jane plan includes five free notes.

It is only worth considering if you use Jane or plan to switch to it. We would not recommend changing practice software only to get a cheaper scribe.`,
    good: ['No copying between systems', 'Low price for unlimited notes', 'Supports live recording and dictation', 'You choose whether files are kept or permanently deleted'],
    less: ['Requires a Jane subscription', 'The scribe is available only in the US, Canada and the UK'],
    prices: ['**AI Scribe:** $15 a month per practitioner, with five free notes', '**Jane Balance:** $59 a month for up to 20 appointments a month', '**Jane Practice:** $79 a month for unlimited appointments'],
  }),
  vendor('upheal', {
    short: 'is an AI note taker for therapists, best for therapy progress notes.',
    best: 'Therapists, including those who see couples and families',
    price: 'Free for typed and dictated notes, then $39 a month for recorded sessions',
    like: 'It is designed for therapy rather than medical visits',
    body: `
Upheal is an AI note taker for mental health professionals. It writes progress notes from therapy sessions and includes video calls.

General medical scribes are built around symptoms, exams and orders. Therapy sessions contain few of these. Upheal supports different therapy styles and covers individual, couples and family sessions.

The free plan does not record sessions. It creates notes from text, dictation or uploaded files. Recording starts at $39 a month for unlimited sessions.

For a comparison of eight therapy tools, see our [guide to AI scribes for therapists](/blog/ai-scribe-for-therapists/).`,
    good: ['Designed for individual, couples and family therapy', 'Built-in video calls with notes', 'Recordings are deleted by default', 'Flat price for unlimited sessions'],
    less: ['Recording is not included in the free plan', 'Not suitable for physical medicine'],
    prices: ['**Free:** notes from text, dictation and uploads', '**AI Notes:** $39 a month, unlimited', '**AI Assistant Pro:** an additional $39 a month', '**Groups:** custom pricing'],
  }),
  sevawell({
    short: 'is an AI note taker and scheduling tool for clinicians, made by us. It is not ready for real patients yet.',
    best: 'Clinicians who want missing information to be clearly marked in the note',
    price: 'Free demo. No price has been set for clinical use',
    like: 'Empty sections say “Not documented” instead of being filled in',
    body: `
Sevawell is an AI note taker and scheduling tool for clinicians. It records a visit, creates a transcript and drafts a clinical note for you to review. It is designed for clinicians who work alone or in small practices, including physiotherapists, speech therapists, mental health clinicians and primary care clinicians.

Sevawell is our product. It is in early access and **it is not ready for real patients yet**. It still needs an outside security check and signed health-privacy agreements. You can test it with made-up visits in [the demo](/demo/).

The sections below list the documentation problems Sevawell is designed to solve and what it does about each one. All patients in the examples are made up.`,
    more: [
      { kind: 'pains', items: [
        { pain: 'Measurements are hard to remember after the visit',
          text: `**The problem:** Notes written at the end of the day depend on memory. Range of motion, scores and readings are easy to mix up.

**What Sevawell does:** It copies numbers exactly as they were said. In the sample physiotherapy visit, the clinician says that the knee bend is 118 degrees and that it was 104 degrees two weeks ago. The note states: “Knee bend: 118°. Two weeks ago: 104°.”

Sevawell is instructed not to calculate new values. It would not add “14° improvement” unless someone said it.`,
          image: { src: '/app-shots/physio-note.webp', width: 1200, height: 1080, alt: 'A physiotherapy progress note in Sevawell. Today’s session says knee bend: 118 degrees, two weeks ago 104 degrees.' } },
        { pain: 'AI notes can include information nobody said',
          text: `**The problem:** An AI scribe can write a normal exam finding or a diagnosis that was never mentioned. These errors are difficult to notice because the sentence reads well.

**What Sevawell does:** It keeps every heading in the template and writes “Not documented” when there is no information for it. In the sample speech therapy visit, the clinician did not give an overall impression, so the Assessment section says “Not documented”.

The same rule applies to diagnoses, billing codes, medicines, dates and trial counts. Sevawell is also instructed not to describe mood, behavior or movement unless someone said it, because it only has the audio.`,
          image: { src: '/app-shots/speech-note.webp', width: 1200, height: 1080, alt: 'A speech therapy note in Sevawell. R at the start of words is 16 out of 20, last week 12 out of 20, and the assessment says not documented.' } },
        { pain: 'Checking a draft against the visit takes time',
          text: `**The problem:** You are responsible for the note you sign, but it is slow to confirm each line from memory.

**What Sevawell does:** The transcript is one click away from the note. You can also name each speaker, and the note uses those names.

When you are signed in, you can ask Sevawell to check a note against its transcript. It lists statements that were not said in the visit, statements that were said differently and information that was left out. This check can miss errors, so you still need to read the note.` },
        { pain: 'Signed notes need to stay unchanged',
          text: `**The problem:** A finished note should not be edited without a record of the change.

**What Sevawell does:** You sign a note with your name and title, and it locks. A signed note cannot be edited or deleted on its own. To add information later, you write an addendum, which appears below the note with your name and the time.` },
        { pain: 'One visit often needs several documents',
          text: `**The problem:** After a visit you may need a progress note, a referral letter and instructions for the patient. Writing each one separately repeats the same work.

**What Sevawell does:** It includes nine templates: a SOAP visit note, an initial assessment, a progress note, a referral letter, patient instructions in plain language and four speech therapy templates. You can edit them or write your own, with up to 8,000 characters of instructions.

It can also draft a follow-up email. The subject line does not mention health information, and the patient’s name is left blank for you to complete. Sevawell does not send the email. You copy it or open it in your own email app.` },
        { pain: 'Finding details from earlier visits is slow',
          text: `**The problem:** Finding what a patient said several visits ago means opening and reading old notes.

**What Sevawell does:** You can ask a question across your saved sessions. The answer includes quotes taken directly from the transcripts. The quotes are copied from the saved text by code and are not written by the AI. If two sessions disagree, Sevawell shows both with their dates.

You can also attach a PDF, Word or CSV file of up to 10 MB to a question.`,
          image: { src: '/app-shots/ask-close.webp', width: 1320, height: 565, alt: 'An answer in Sevawell’s chat, with quotes from the session it came from.' } },
        { pain: 'It is often unclear where recordings are stored',
          text: `**The problem:** You need to be able to tell patients who receives their recording and how long it is kept.

**What Sevawell does:** The audio is sent to AssemblyAI for transcription, and we ask AssemblyAI to delete it afterwards. Our server does not keep the recording. Your browser keeps an encrypted copy until the words are saved, so that a crash does not lose the visit.

Notes and transcripts are encrypted in your account. An activity list shows when a note was opened, changed or deleted. Notes are drafted by Claude, made by Anthropic, which may keep the text for up to 30 days.` },
      ] },
      { kind: 'note', title: 'What Sevawell does not do yet', text: `
- It cannot be used with real patients. Use it for practice visits only.
- It does not connect to records systems. You copy and paste the note.
- It does not suggest billing codes or diagnoses.
- It does not record in the background on a phone. The screen has to stay on.` },
    ],
    good: ['Missing information is marked “Not documented”', 'Numbers are copied as they were said', 'Notes can be checked against the transcript, signed and locked', 'Four templates for speech therapy', 'The demo does not require an account'],
    less: ['Not ready for real patients', 'No integration with records systems', 'No billing codes. Freed, Twofold and Suki offer them'],
    prices: ['**Demo:** free, with no account required', '**Clinical use:** not available yet, and no price has been set'],
  }),
];

export default {
  slug: 'ai-note-taker-for-clinicians',
  topic: 'notes',
  tag: '9 tools',
  date: '2027-01-04',
  title: '9 Best AI Note Takers for Clinicians in 2027',
  description: 'A comparison of nine AI note takers for clinicians, including Heidi, Freed, Twofold and Nabla, with pricing, pros, cons and who each one suits.',
  dek: 'A comparison of nine AI note takers by price, privacy, records-system integration and the type of clinician each one suits.',
  cover: { alt: 'Line drawing of a clipboard with a pen writing a note, beside a stethoscope and a blood pressure gauge.', tint: 'peach', figures: [['stethoscope', 232, 322, 430], ['gauge', 972, 318, 430], ['clipboard', 614, 316, 540, true]] },
  body: [
    `
Clinical notes take time, and many clinicians finish them after their last patient has left. Notes written later also depend on memory, which makes details easier to miss.

AI note takers address this by listening to the visit and drafting the note. The tools differ in price, in how they handle recordings, in whether they connect to your records system and in how they treat missing information.

This guide compares nine AI note takers for clinicians. For each one, we cover what it is, who it is for, its pros and cons, and its pricing.`,
    { kind: 'note', title: 'How we made this list', text: 'Sevawell is our product, and it is number nine on this list. It is in early access and **not ready for real patients yet**. We have not used the other eight tools with patients. Our reviews of them are based on their websites, pricing pages and security pages, read on January 2, 2027, and on published research.' },
    `
## What is an AI note taker for clinicians?

An AI note taker for clinicians is software that listens to a patient visit, creates a transcript and drafts a clinical note. It is also called an AI scribe, an ambient scribe or ambient documentation software.

The result is a draft. The clinician still has to review, correct and sign it. In a [2026 study](https://mednews.uw.edu/news/AI-scribes-lower-quality), 30 raters compared notes from 11 AI scribes with notes from 18 clinicians, based on the same five recorded visits. The notes written by clinicians were rated higher.

## What to look for in an AI note taker

- **Missing information:** The tool should show a gap when something was not said. It should not fill in an exam finding or diagnosis.
- **Business associate agreement (BAA):** In the US, a company that handles patient information for a covered practice needs to sign one. Check which plans include it.
- **Recording and transcript retention:** Check whether each one is kept, for how long and which other companies receive it.
- **Records-system integration:** Some tools send the note to your system. Others require copy and paste.
- **Specialty templates:** Check that there is a template for your type of visit.
- **Monthly limits:** Count your visits before choosing a plan. A 40-note plan covers about two visits per working day.

## 9 best AI note takers for clinicians in 2027

Here are the best AI note takers for clinicians:`,
    { kind: 'quick', tools: null },
    'Each tool is reviewed in more detail below.',
    ...tools,
    '## Comparison of AI note takers for clinicians',
    { kind: 'table', label: 'The nine note takers compared', head: ['Tool', 'Best for', 'Starting price', 'Records system', 'Free option'], rows: [
      ['Heidi', 'Free plan', 'Free, then $110 a month billed yearly', 'On Teams', 'Free plan'],
      ['Freed', 'Solo clinicians', '$39 a month for 40 notes', 'One-click push on Premier', '7-day trial'],
      ['Twofold', 'One simple plan', '$49 a month billed yearly', 'Copy and paste', '7-day trial'],
      ['Nabla', 'Published evidence', 'Not published', 'Epic and others', 'Yes'],
      ['Suki', 'Orders and codes', 'Not published', 'Four large systems', 'Ask'],
      ['Abridge', 'Health systems', 'Not published', 'Set up with your IT team', 'No'],
      ['Jane', 'Allied health on Jane', '$15 a month plus a Jane plan', 'Built into Jane', '5 notes'],
      ['Upheal', 'Therapists', '$39 a month to record', 'Its own records plan', 'Free plan'],
      ['Sevawell', 'Practice visits only', 'Free demo', 'Copy and paste', 'Demo'],
    ] },
    `
## How to test an AI note taker

Test each tool with a colleague and a made-up visit before you use it with a patient. Use the same script for every tool so that you can compare the results.

1. **State two similar numbers.** For example, “118 degrees today, and 104 degrees two weeks ago.” Check that both are correct and in the right order.
2. **Leave out the exam.** Check whether the note shows a gap or adds findings.
3. **Correct yourself.** Say “5 milligrams”, then change it to 10. The note should say 10.
4. **Talk at the same time.** Check whether the speakers are identified correctly.
5. **Measure the total time.** Count from the end of the visit until a note you would sign is in your records system.

## Which AI note taker should you choose?

- **Heidi** is the best place to start if you want a free plan.
- **Freed** is a good choice for solo clinicians who want the tool to learn their format.
- **Twofold** is a good choice if you want one plan with a BAA and clear retention rules.
- **Nabla, Suki and Abridge** are better suited to hospitals and larger groups.
- **Jane** is the simplest option if your clinic already uses it.
- **Upheal** is the best fit for therapists on this list.
- **Sevawell** is not available for clinical use yet. You can [try the demo](/demo/) to see how it handles missing information.

If booking takes more of your time than notes, see our [guide to patient scheduling software](/blog/patient-scheduling-software/).

## Frequently asked questions`,
    { kind: 'faq', items: [
      ['Are AI note takers HIPAA compliant?', 'It depends on the company and on how you use the tool. The company should sign a business associate agreement (BAA) with you and explain how it protects and deletes patient information. Heidi, Freed, Twofold and Upheal describe their agreements on their websites. Get a signed agreement before you record a real visit.'],
      ['Do I need to tell patients that I use an AI note taker?', 'Yes, we recommend telling patients and asking for their agreement. Recording laws differ by location, and some US states require everyone in the conversation to agree. Check the rules that apply to your practice.'],
      ['How much time do AI note takers save?', 'Results vary. In a [randomized trial at UCLA](https://www.uclahealth.org/news/release/ucla-study-finds-ai-scribes-may-reduce-documentation-time), one tool reduced the time spent on each note by about 41 seconds, compared with 18 seconds in the comparison group.'],
      ['Is there a free AI note taker for clinicians?', 'Yes. Heidi has a free plan with unlimited transcription for one person. Upheal’s free plan creates notes from typed or dictated text. Jane includes five free notes with every plan.'],
      ['Can I use Sevawell with patients?', 'Not yet. Sevawell is in early access and still needs an outside security check and signed health-privacy agreements. You can try it with made-up visits in [the demo](/demo/).'],
    ] },
  ].map((part) => (part.kind === 'quick' ? { ...part, tools } : part)),
};
