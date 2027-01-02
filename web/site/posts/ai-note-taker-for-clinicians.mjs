import { sevawell, vendor } from './vendors.mjs';

const tools = [
  vendor('heidi', {
    short: 'The best free place to start',
    best: 'Trying a scribe on a full clinic day without paying first',
    price: 'Free for one person. Paid seats from $110 a month, billed yearly',
    like: 'The free plan has unlimited transcription, so it survives a real Monday',
    body: `
Most free plans in this corner of software are a tease. You get ten notes, you fall in love, and on Wednesday a wall appears. Heidi’s free plan gives one clinician unlimited transcription with the standard templates, which means you can run it for a whole month of ordinary clinics and decide on evidence.

What you’ll bump into is everything around the note. Dictation, questions to the AI, advanced templates and sharing all have a weekly allowance on the free plan. If you see eight people a day and only want the draft, you may never notice. If you want your own template for every visit type, you’ll notice by Thursday.

Heidi has also grown well past scribing. Its pricing page now talks about agents, forms and correspondence, so expect a busier screen than a plain note taker.`,
    good: ['Unlimited transcription on the free plan', 'A business associate agreement (the HIPAA contract, or BAA) is available to every covered entity', 'A Mac app as well as the browser', 'Room to grow, with team plans and records-system links'],
    less: ['The useful extras are rationed on the free plan, so heavy template users will end up paying', 'Connecting your records system is a Teams feature, and Teams has no public price'],
    prices: ['**Free:** one seat, unlimited transcription, standard templates, limited extras', '**Standard:** $110 a month, billed yearly. Heidi says that saves $480 a year, which makes it $150 month to month', '**Max:** $299 a month, billed yearly, with more AI usage', '**Teams:** ask for a quote'],
  }),
  vendor('freed', {
    short: 'For a solo clinician who wants it working by lunch',
    best: 'One clinician, a browser-based records system and no IT department',
    price: 'From $39 a month for 40 notes, or $79 for unlimited',
    like: 'You fix one note, and it learns how you like them',
    body: `
Freed feels like it was built by somebody who has watched a family doctor chart on a Sunday. You edit a note the way you’d have written it, ask Freed to learn your style, and later notes lean that way. For anyone who has spent an evening wrestling with a template builder (hello), that’s a lovely bit of mercy.

Do the sums on the plans before you pick one. Starter includes 40 notes a month, and with 20 working days that’s two notes a day. It suits someone who sees patients on Tuesdays. Everybody else is really choosing between Core and Premier.

Premier is where the last mile lives. It pushes the finished note into a browser-based records system with one click, and it’s also where the billing codes and patient letters are. If copying and pasting 20 notes a day is the thing that’s wearing you down, that’s the plan to price up.`,
    good: ['Learns your format from your own edits', 'Seven-day trial, with no card needed', 'Residents and students get Core for free', 'Says it doesn’t store patient recordings'],
    less: ['40 notes a month on Starter runs out fast, so the real starting price for most people is $79', 'Sending notes into your records system needs Premier'],
    prices: ['**Starter:** $39 a month, 40 notes', '**Core:** $79 a month, unlimited notes and a template builder', '**Premier:** $119 a month, or $104 billed yearly, with codes, letters and records-system push', '**Groups:** custom'],
  }),
  vendor('twofold', {
    short: 'One plan with everything in it',
    best: 'People who never want to read a feature comparison table again',
    price: '$19 for the first month, then $69, or $49 billed yearly',
    like: 'Every feature and the BAA come with the one plan',
    body: `
Twofold has one plan. That’s the pitch, and honestly, it’s a good pitch. Notes are unlimited, codes are included, treatment plans are included, and nobody asks you to “contact sales” to get a BAA signed.

The bit we’d point a privacy-minded clinician to is its [security page](https://www.trytwofold.com/security), which is unusually specific. Recordings aren’t saved to its storage. Notes and transcripts stay until you delete them. You can also ask for transcripts to be deleted as soon as each note is written, or after 30 days. Most companies give you a padlock icon and a feeling.

The trade is the last step. Twofold works with any records system because you copy and paste, so there’s still a small daily chore at the end.`,
    good: ['One price, and the BAA is included', 'Clear, written answers about what is kept and for how long', 'The yearly price is among the lowest here for unlimited notes', 'Seven-day trial with no card'],
    less: ['You paste each note into your records by hand', 'The $49 price means paying $588 up front'],
    prices: ['**Monthly:** $19 for the first month, then $69', '**Yearly:** $588, which works out at $49 a month', '**Groups:** custom'],
  }),
  vendor('nabla', {
    short: 'The one with a randomized trial behind it',
    best: 'Clinics and hospitals that will be asked “where’s the evidence?”',
    price: 'Not published. There’s a free way to try it',
    like: 'It has been through a proper randomized trial',
    body: `
In a field full of “saves you two hours a day”, Nabla has something rarer, which is a trial. UCLA researchers [randomly assigned 238 physicians](https://www.uclahealth.org/news/release/ucla-study-finds-ai-scribes-may-reduce-documentation-time) to Nabla, Microsoft’s DAX Copilot or their usual way of working. With Nabla, the average time spent writing a note fell by 41 seconds, from 4 minutes 30 seconds to 3 minutes 49. In the comparison group it fell by 18 seconds.

Is 41 seconds a revolution? No. Over 20 notes it’s about a quarter of an hour, and we’d still take a quarter of an hour. The same trial found that the notes “occasionally” had clinically significant mistakes, mostly things left out and wrong pronouns. Both halves of that sentence are useful when you’re choosing.

Beyond the note, Nabla does dictation inside Epic and other big records systems, and suggests visit and diagnosis codes with the final decision left to you.`,
    good: ['Real trial evidence, published in NEJM AI', 'Dictation built into Epic and other large records systems', 'Retention settings your organization can set', 'Apps for the web, phones and Chrome'],
    less: ['No public price, so a solo clinician has to ask', 'The site speaks mostly to health systems, and the buying process follows'],
    prices: ['**Free:** the site has a “Try it for free” button, without saying what the limits are', '**Paid:** ask Nabla for a quote'],
  }),
  vendor('suki', {
    short: 'For orders and codes inside a big records system',
    best: 'Groups already on Epic, Oracle Health, athenahealth or MEDITECH',
    price: 'Not published',
    like: 'It prepares the orders you mentioned out loud, for you to approve',
    body: `
Writing the note is only part of what happens after a patient leaves. You said “let’s get an X-ray”, and now somebody has to go and order the X-ray. Suki listens for that. It sets up the order from the conversation and leaves it in the records system for you to check and approve.

It’s also good at the messy visit. You can run several recordings for the same patient, before and after imaging for example, and end up with one note. Patient instructions come in 80 languages, aimed at a fifth-grade reading level.

If you work alone with a simple records system, this is a lot of engine for your driveway. Suki is made for organizations with one of the four big systems and somebody to manage the rollout.`,
    good: ['Orders are prepared from the conversation, then wait for your approval', 'Works in real time with four of the largest records systems', 'Patient instructions in 80 languages', 'One note from several recordings'],
    less: ['Everything starts with a sales call, so you can’t compare prices tonight', 'More than a small private practice is likely to need'],
    prices: ['**All plans:** ask Suki for a quote'],
  }),
  vendor('abridge', {
    short: 'For a whole health system',
    best: 'Hospitals buying for hundreds of clinicians at once',
    price: 'Not published',
    like: 'Large hospitals have already been through the rollout, and will tell you about it',
    body: `
Abridge is the one you get given. Its site says more than 300 health systems use it, and its customer stories include Geisinger growing to over 1,000 clinicians. If your hospital is choosing a scribe this year, it’s probably in the meeting.

You can’t really choose it as an individual, which is why this entry is short. There’s no price and no sign-up button, only “Contact Us”. If you’re employed by a large system, ask your informatics team whether it’s already on the way before you pay for something yourself. People do end up paying for a second scribe out of their own pocket for months. It’s a sad way to spend $79.`,
    good: ['Used by more than 300 health systems, by its own count', 'Customer stories you can check, including one that covers 22 pediatric specialties', 'Made for large rollouts'],
    less: ['There’s no way to sign up on your own', 'No public price or trial'],
    prices: ['**All plans:** ask Abridge for a quote'],
  }),
  vendor('jane', {
    short: 'For allied health clinics that already use Jane',
    best: 'Physios, chiropractors, massage therapists and dietitians on Jane',
    price: '$15 a month for each practitioner, on top of a Jane plan',
    like: 'The note is written inside the chart, so there’s nothing to paste',
    body: `
The best scribe is often the one that’s already in the room. Jane runs the bookings and charts for a great many allied health clinics, and its scribe starts from the client’s chart. You press record there, and the draft lands there.

At $15 a month for unlimited notes, it’s the cheapest add-on in this guide. Every Jane plan includes five free notes, so trying it costs you one afternoon.

If you aren’t on Jane, don’t move house for the doorbell. Switching your whole clinic to get a cheaper scribe is a big project, and Jane’s full Practice plan is $79 a month before the scribe.`,
    good: ['No copying, because the draft is already in the chart', 'The lowest price here for unlimited notes', 'Record live, or dictate after the session', 'You choose whether files are kept or permanently deleted'],
    less: ['Only makes sense if you run your clinic on Jane', 'Available in the US, Canada and the UK for now'],
    prices: ['**AI Scribe:** $15 a month per practitioner, or five notes free', '**Jane Balance:** $59 a month, up to 20 appointments a month', '**Jane Practice:** $79 a month, unlimited appointments'],
  }),
  vendor('upheal', {
    short: 'For therapists',
    best: 'Therapy notes, including couples and families',
    price: 'Free for typed and dictated notes. $39 a month for recorded sessions',
    like: 'It was designed for a 50-minute conversation',
    body: `
Therapy breaks general scribes in an interesting way. There’s no exam, hardly any numbers, and the most important sentence may be something a client said once, quietly, near the end. Upheal is built for that. It handles couples and families, it knows different therapy styles, and it has video calls built in.

The free plan doesn’t record sessions. It turns typed, dictated or uploaded material into notes. Recording starts at $39 a month, which is a flat fee however many people you see.

We’ve written a [whole guide to AI scribes for therapists](/blog/ai-scribe-for-therapists/), with eight tools compared for solo, group and insurance-based practices.`,
    good: ['Made for therapy, including couples and families', 'Video calls with notes built in', 'Recordings are deleted by default', 'A flat fee for unlimited sessions'],
    less: ['The free plan leaves out recording, which is the part most people came for', 'Not meant for physical medicine, so there’s little here for a knee'],
    prices: ['**Free:** notes from text, dictation and uploads', '**AI Notes:** $39 a month, unlimited', '**AI Assistant Pro:** another $39 a month', '**Groups:** ask for a quote'],
  }),
  sevawell({
    short: 'Ours. For notes that leave a blank where others might guess',
    best: 'Clinicians who would rather see “Not documented” than a confident invention',
    price: 'The demo is free. We haven’t set a price for clinical use',
    like: 'Well, we made it. So here’s exactly what it does, and what it can’t do yet',
    body: `
This one is ours, so take the praise with salt and check it against [the demo](/demo/). It’s ninth on purpose. Sevawell is in early access and **it isn’t ready for real patients yet**. It still needs an outside security check and signed health-privacy agreements, and we’d be annoyed if anybody in this list skipped those.

What we can do is show you how it behaves, in detail. Everything below comes from the sample clinic in the demo, where all the patients are made up.`,
    more: [
      { kind: 'pains', items: [
        { pain: 'It’s ten to nine, and you can’t remember if the knee was 104 or 118.',
          text: `Amara is in week six of knee rehab. During the session her physiotherapist says out loud that the bend is 118 degrees, and that it was 104 two weeks ago. Her progress note has both: “Knee bend 118°, two weeks ago 104°.”

Sevawell copies numbers exactly as they were said. It’s told never to work out a new one, so you won’t find a helpful “14° improvement” that nobody measured or mentioned. If you want the sum in the note, say the sum.`,
          image: { src: '/app-shots/physio-note.webp', width: 1200, height: 1080, alt: 'Amara’s progress note in Sevawell. Today’s session says knee bend 118 degrees, two weeks ago 104 degrees.' } },
        { pain: 'The draft sounds sure of itself about something nobody said.',
          text: `This is the scary one, because a smooth sentence is easy to sign. So gaps in a Sevawell note stay visible. Every heading in the template appears every time, and an empty one says “Not documented”.

Take Maya, who is seven and working on her R sounds. Her scores are there: 16 out of 20 at the start of words, up from 12 last week, and 5 out of 10 in sentences with a spoken model before each one. Her clinician never gave an overall impression, so the Assessment says “Not documented”. That’s your cue to add one line, and it takes ten seconds.

The same rule covers diagnoses, billing codes, medicines, dates and trial counts. It also won’t write “appeared anxious” or “walked with a limp” unless somebody said so, because a microphone can’t see.`,
          image: { src: '/app-shots/speech-note.webp', width: 1200, height: 1080, alt: 'Maya’s speech therapy note. R at the start of words is 16 out of 20, last week 12 out of 20, and the assessment says not documented.' } },
        { pain: 'You changed the dose, and the whole visit hangs on that one line.',
          text: `Daniel came in about his blood pressure. His home readings averaged 138/86, it was 146/90 in the room, and his amlodipine goes from 5 mg to 10 mg, once a day. The plan in his note says just that, along with the blood test he needs this week and what to do if his ankles get more swollen.

The transcript is one click from the note. So when you think “did I really say 10?”, you can go and look at the sentence. If two people’s words were mixed up, you can name the speakers, and the note uses those names.` },
        { pain: 'You need the referral letter too. And something the patient can actually read.',
          text: `One visit can become more than one document. There are nine built-in templates: a SOAP visit note, an initial assessment, a progress note, a referral letter, patient instructions in plain words, and four for speech therapy. You can edit any of them, or write your own with up to 8,000 characters of instructions, which is enough to be extremely fussy.

Sevawell can also draft the follow-up email. The subject line says nothing about the person’s health, the name is left as a blank for you to fill in, and impressions that were only for you are left out. It never sends anything. You copy it, or open it in your own email app.` },
        { pain: 'It’s your name at the bottom, and it’s late, and you’re skimming.',
          text: `When you’re signed in, you can ask Sevawell to check a note against its transcript. It sorts what it finds into three piles: not said in the visit, said differently, and left out of the note. It can miss things, and it says so, so it’s a second look rather than a replacement for yours.

When you’re happy, you sign the note with your name and title, and it locks. Nobody can edit or delete a signed note, including you. If you remember something on the drive home, you add an addendum underneath, with your name and the time on it.` },
        { pain: '“What did she say about her sleep last time?”',
          text: `Ask it. Questions run across your past sessions, and the answer comes with quotes cut directly from the transcripts. The quotes are lifted from the saved text by code, so the AI can’t make one up. If two sessions disagree, you get both, each with its date.

You can attach a PDF, a Word file or a CSV of up to 10 MB to a question as well.`,
          image: { src: '/app-shots/ask-close.webp', width: 1320, height: 565, alt: 'An answer in Sevawell’s chat, with quotes from the session it came from.' } },
        { pain: 'You want to know where the recording went.',
          text: `The sound goes to a company called AssemblyAI to become text, and then we ask them to delete it. Our server doesn’t keep it. Your own browser holds an encrypted copy until the words are saved, so a crash halfway through doesn’t lose the visit, and then that copy goes too. Your notes and transcripts are stored encrypted in your own account, and there’s a list of who opened or changed something, and from where.

The draft is written by Claude, from Anthropic, which may keep the text for up to 30 days. We’d rather tell you that here than have you find it in a policy.` },
      ] },
      { kind: 'note', title: 'What Sevawell can’t do yet', text: `
- Be used with real patients. Practice visits only, please.
- Push a note into your records system. You copy and paste it.
- Suggest billing codes or a diagnosis. We left those out deliberately.
- Record in the background on a phone. It works there, but the screen has to stay on.` },
    ],
    good: ['Gaps say “Not documented” and are never filled with a guess', 'Numbers are copied as they were said', 'Every clinical note ends with a line asking a clinician to check it', 'Four templates made for speech therapy', 'You can try it with no account, and your microphone stays off'],
    less: ['It isn’t ready for real patients, which rules it out for your clinic today', 'No link to records systems, so you’d be pasting', 'If you need codes, choose Freed, Twofold or Suki'],
    prices: ['**Demo:** free, with no account', '**Clinical use:** no price yet, because it isn’t open for clinical use yet'],
  }),
];

export default {
  slug: 'ai-note-taker-for-clinicians',
  topic: 'notes',
  tag: '9 tools',
  date: '2027-01-04',
  title: '9 Best AI Note Takers for Clinicians in 2027',
  description: 'Nine AI note takers compared for real clinics, from Heidi and Freed to Suki and Abridge, with prices, BAAs and the catch in each one.',
  dek: 'We went through the small print of eight AI scribes, then added our own. Here’s who each one is for, what it costs and where it’ll annoy you.',
  cover: { alt: 'Line drawing of a clipboard with a pen writing a note, beside a stethoscope and a blood pressure gauge.', tint: 'peach', figures: [['stethoscope', 232, 322, 430], ['gauge', 972, 318, 430], ['clipboard', 614, 316, 540, true]] },
  body: [
    `
Nobody trains for eight years because they love typing. And yet there you are at ten to nine, dinner gone cold, trying to remember whether the knee bent to 104 degrees or 118.

AI note takers promise to fix that. They listen to the visit, they write the draft, you check it and go home. Some of them really do this well. Some of them write a beautiful paragraph about an exam that never happened (we’ll come back to that, because it matters more than anything else here).

So we read the pricing pages, the security pages and the small print for eight of the big ones, all on January 2, 2027. Then we added a ninth, which is ours.`,
    { kind: 'note', title: 'Who’s writing this', text: 'We make Sevawell, number nine on this list. It’s in early access and **isn’t ready for real patients yet**, so we can’t tell you to use it in your clinic today. We’ve used Sevawell ourselves. We haven’t run visits through the other eight, so what we say about them comes from their own websites and published research.' },
    '## The short version',
    { kind: 'quick', tools: null },
    `
If you only have a minute: **start with Heidi’s free plan** if you’re curious, **pay for Freed or Twofold** if you work alone and already know you want this, and **ask your IT team** before doing anything if you work for a hospital.

## What is an AI note taker for clinicians?

It’s software that listens to a visit, turns the talking into text, and drafts a clinical note from it. You’ll also see it called an AI scribe, an ambient scribe or ambient documentation. They’re all the same idea wearing different badges.

The word to hold on to is *draft*. A clinician still reads it, corrects it and signs it. In a [2026 study](https://mednews.uw.edu/news/AI-scribes-lower-quality), 30 raters compared notes from 11 AI scribes with notes from 18 human clinicians, all made from the same five recorded visits. The human notes came out better. That doesn’t make scribes useless, since starting from a decent draft beats starting from a blank page. It does mean nobody should be signing these things on autopilot.

## What to look for in an AI note taker

Every one of these tools will show you a lovely note in the sales video. These are the questions that separate them by week three.

- **What does it do when you didn’t say something?** This is the big one. You want a visible gap, not a tidy sentence about a normal heart exam you never did. Test it. Leave something out on purpose, and see what comes back.
- **Will they sign a BAA?** In the US, a company that handles patient information for you needs to sign a business associate agreement. Some include it on every plan, and some keep it for bigger ones. Get it before the first real visit.
- **What happens to the recording?** Ask whether it’s kept, for how long, and who else gets it. “We take privacy seriously” is not an answer.
- **How does the note get into your records?** Some push it in with one click. Others mean copy and paste, which is fine at 6 visits a day and maddening at 25.
- **Does it fit your kind of visit?** A note for a sore throat and a note for speech therapy have almost nothing in common. Look for your own specialty’s template, and read it properly.
- **What does a full month cost?** Count your visits. A 40-note plan is two a day.

## The 9 best AI note takers for clinicians

Alright, let’s go through them.`,
    ...tools,
    '## All nine side by side',
    { kind: 'table', label: 'The nine note takers compared', head: ['Tool', 'Best for', 'Starting price', 'Into your records', 'Free to try'], rows: [
      ['Heidi', 'A free start', 'Free, then $110 a month billed yearly', 'On Teams', 'Free plan'],
      ['Freed', 'Solo clinicians', '$39 a month for 40 notes', 'One click, on Premier', '7 days'],
      ['Twofold', 'One simple plan', '$49 a month billed yearly', 'Copy and paste', '7 days'],
      ['Nabla', 'Trial evidence', 'Not published', 'Epic and others', 'Yes'],
      ['Suki', 'Orders and codes', 'Not published', 'Four big systems', 'Ask'],
      ['Abridge', 'Health systems', 'Not published', 'Set up with your IT team', 'No'],
      ['Jane', 'Allied health on Jane', '$15 a month plus Jane', 'Already in the chart', '5 notes'],
      ['Upheal', 'Therapists', '$39 a month to record', 'Its own records plan', 'Free plan'],
      ['Sevawell', 'Practice visits, for now', 'Free demo', 'Copy and paste', 'Demo'],
    ] },
    `
## How to test one in an afternoon

Please don’t start with a real patient. Grab a colleague and a coffee, and act out one visit. It takes 20 minutes and teaches you more than any list, including this one.

1. **Say two numbers that are easy to mix up.** “It’s 118 today, and it was 104 two weeks ago.” Check both, and check which is which.
2. **Skip the exam.** Then see whether the note admits it.
3. **Change your mind out loud.** “Let’s try 5 milligrams. Actually, no, 10.” The note should say 10.
4. **Talk over each other.** Real people do.
5. **Time the boring part.** Start a timer when the visit ends, and stop it when a note you’d sign is in your records. That number is the product.

If you’d like to see the sort of note we think you should expect, [open our demo](/demo/) and compare Daniel’s note with what he and his clinician said.

## The bottom line

The best AI note taker is the one whose mistakes you can spot. Speed is nice, but a fast note that’s quietly wrong costs you far more than 41 seconds.

For most people working alone, we’d try Heidi for free this week, then compare it with Freed or Twofold on the same made-up visit. Therapists should go straight to [our therapy guide](/blog/ai-scribe-for-therapists/). And if the phone is the thing eating your day, have a look at [patient scheduling software](/blog/patient-scheduling-software/) before you buy a scribe at all.`,
    '## Questions people ask',
    { kind: 'faq', items: [
      ['Are AI note takers HIPAA compliant?', 'Software isn’t compliant all by itself. What matters is whether the company signs a business associate agreement with you, and how it protects and deletes patient information. Heidi, Freed, Twofold and Upheal all describe their agreements on their websites. Get the signed copy before you record a real visit.'],
      ['Do I need to tell patients I’m using one?', 'Yes, tell them. Recording laws differ from place to place, and some US states need everyone in the room to agree. Even where the law is relaxed, asking is the decent thing to do. “I use a tool that drafts my notes so I can look at you instead of the screen. Is that okay?” works well.'],
      ['How much time do they save?', 'Less than the adverts say, and still enough to matter. In a [randomized trial at UCLA](https://www.uclahealth.org/news/release/ucla-study-finds-ai-scribes-may-reduce-documentation-time), one tool cut the time spent on each note by about 41 seconds, against 18 seconds in the comparison group.'],
      ['Is there a free AI note taker for clinicians?', 'Heidi has a free plan with unlimited transcription for one person. Upheal’s free plan makes notes from typed or dictated text, and Jane includes five free notes on every plan.'],
      ['Can I use Sevawell with my patients?', 'Not yet. It’s in early access, and it still needs an outside security check and signed health-privacy agreements. You can try it with made-up visits in [the demo](/demo/) today.'],
    ] },
  ].map((part) => (part.kind === 'quick' ? { ...part, tools } : part)),
};
