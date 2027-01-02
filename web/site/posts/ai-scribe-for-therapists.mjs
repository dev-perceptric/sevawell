import { sevawell, vendor } from './vendors.mjs';

const tools = [
  vendor('upheal', {
    short: 'Our first stop for a solo therapist',
    best: 'Solo therapists, especially if some of your work is couples or families',
    price: '$39 a month for unlimited recorded sessions. Free for typed notes',
    like: 'Couples and families are in the main plan, not two tiers up',
    body: `
Upheal has clearly met a therapist. Its $39 plan covers individuals, couples and families, lets the note follow the way you work, and has video calls built in, so the note and the session live in the same place. It’s a flat fee, so a week with 30 clients costs the same as the week you took off.

The detail we like most is a small one. Recordings are deleted by default. Plenty of companies will delete them if you find the setting. Here, you’d have to go out of your way to keep them.

The catch is the free plan, which doesn’t record. You can type, dictate or upload, and it’ll turn that into a note for an individual client. It’s a fair way to see if you like the writing. It won’t show you the thing you’re thinking of paying for, so use the trial for that.`,
    good: ['Couples and families on the standard paid plan', 'Recordings are deleted by default', 'Video calls with the note written for you', 'Treatment plans that link goals to each note', 'It says your sessions never train its AI without your and your client’s permission'],
    less: ['The free plan leaves recording out', 'Heavy use of the AI Assistant doubles the bill, at another $39 a month'],
    prices: ['**Free:** typed, dictated and uploaded notes, individual therapy only', '**AI Notes:** $39 a month, unlimited', '**AI Assistant Pro:** add $39 a month', '**Groups:** ask for a quote. There’s a 30-day money-back guarantee'],
  }),
  vendor('mentalyc', {
    short: 'For therapists who answer to insurance',
    best: 'Insurance-based practices that need goals and medical necessity in every note',
    price: 'From $14.99 a month for 40 notes, billed yearly',
    like: 'Goals from the treatment plan turn up in the progress note, where reviewers look for them',
    body: `
If you’ve ever had a claim sent back because the note didn’t tie the session to a goal, you’ll get along with Mentalyc. Medical necessity goes in every note. From the Basic plan up, progress notes follow the goals in the treatment plan. It’s the least romantic feature in this guide, and it may be the one that pays your rent.

Count your sessions before you choose. Mini’s 40 notes come to about nine a week. Basic’s 100 is about 23. A full caseload of 30 or more a week needs Pro, with 160. And look at who you see, because children, couples and families only start on Pro, and groups start on Super.

It also has something called Alliance Genie, which scores the working relationship after each session. Some therapists will love that. Some will feel their eye twitch. You know which one you are.`,
    good: ['Medical necessity in every note, on every plan', 'Notes that follow treatment plan goals, from Basic up', 'Notes for EMDR, play therapy and psychiatry on Pro', 'The agreement (BAA) is created when you sign up', 'The recording is deleted once the note is ready'],
    less: ['Monthly limits on every plan, so a busy month can push you up a tier', 'Couples and families cost $59.99 a month here, and $39 at Upheal'],
    prices: ['**Mini:** $14.99 a month, 40 notes', '**Basic:** $29.99 a month, 100 notes and treatment plans', '**Pro:** $59.99 a month, 160 notes, with couples, families and billing codes', '**Super:** $99.99 a month, 330 notes and group therapy', 'All billed yearly. The 14-day trial needs no card'],
  }),
  vendor('blueprint', {
    short: 'For help before and between sessions',
    best: 'Therapists who want session prep and letters as well as notes',
    price: '$69 a month beside your records system, or $129 with one included',
    like: 'It writes the letters you’ve been avoiding',
    body: `
There’s the progress note, and then there’s everything else. The school letter. The accommodation letter. The court letter, which you’ve moved to tomorrow’s list four times. Blueprint drafts those, along with after-visit summaries and discharge summaries, and it prepares you for the next session with a recap of the last one.

It comes in two sizes. For $69 a month it works beside the records system you already have. For $129 it *is* the records system, with bookings, reminders, video calls and insurance billing. If you’re paying for software you quietly resent, price up the bigger one.

For notes alone, $69 is a lot next to Upheal’s $39. Pay for Blueprint because you want the prep and the letters.`,
    good: ['Drafts school, court, accommodation and medical necessity letters', 'Session prep from what happened last time', 'Two ways to buy it, with or without records', 'Recordings are permanently deleted after transcription'],
    less: ['Costs more than most if notes are all you need', 'The cheaper plan means copying notes into your own system'],
    prices: ['**Beside your records system:** $69 a month per person, with five free sessions to start', '**All-in-one:** $129 a month per person, with a 30-day trial', '**Enterprise:** custom'],
  }),
  vendor('simplepractice', {
    short: 'For therapists already on SimplePractice',
    best: 'Anyone whose bookings, billing and notes already live there',
    price: '$35 a month, on top of a plan from $49',
    like: 'There’s no second login, and nothing to paste',
    body: `
SimplePractice says more than 275,000 practitioners use it, so there’s a decent chance you’re reading this with it open in another tab. In that case, try its Note Taker first. It writes a progress note from a recorded session or from dictation, for video and in-person work, and it’s free for 30 days.

The add-ons need a careful look. Note Taker is $35. Care Aide is $59, and it includes Note Taker along with a treatment planner and client summaries. So on the Starter plan you’d pay $84 a month with notes, or $108 with the lot.

If you aren’t on SimplePractice already, a note taker is a strange reason to move your whole practice. Bring it up when you’re next fed up with your records system.`,
    good: ['The note is where the chart is', 'Thirty days free before you pay for the add-on', 'Works from a recording or from dictation'],
    less: ['You need a SimplePractice plan first, so the real starting price is $84 a month', 'Two overlapping add-ons make it easy to buy the wrong one'],
    prices: ['**Note Taker:** $35 a month', '**Care Aide:** $59 a month for the account owner, and it includes Note Taker', '**SimplePractice plans:** $49, $79 or $99 a month. New accounts had 50% off for three months when we looked'],
  }),
  vendor('twofold', {
    short: 'One price, with a very clear privacy page',
    best: 'Therapists and prescribers who want unlimited notes and no add-ons',
    price: '$49 a month billed yearly, or $69 monthly',
    like: 'You can have transcripts deleted the moment the note is written',
    body: `
Some therapists are fine with an AI draft and not at all fine with a word-for-word transcript of a session sitting on a server. Fair enough. Twofold can delete each transcript as soon as its note is made, or after 30 days. You ask, and its team turns it on. It also says recordings aren’t saved to its storage in the first place.

Everything comes in the one plan, including treatment plans and billing codes, which makes it a good match if you prescribe as well as talk.

It’s made for medical clinicians too, so it doesn’t go as deep into therapy as Upheal or Mentalyc. Try it on a session where nothing much “happened”, and see whether it understands that something did.`,
    good: ['Automatic deletion of transcripts, if you want it', 'Unlimited notes, treatment plans and codes in one plan', 'The BAA is included'],
    less: ['Therapy is one of many fields it serves', 'You paste notes into your records yourself'],
    prices: ['**Monthly:** $19 for the first month, then $69', '**Yearly:** $588, or $49 a month', '**Groups:** custom. The seven-day trial needs no card'],
  }),
  vendor('carepatron', {
    short: 'For a brand-new practice with no money',
    best: 'Your first few clients, when every subscription hurts',
    price: 'Free up to 100 appointments, then $31 a month billed yearly',
    like: 'Bookings, video calls and an AI scribe on the free plan',
    body: `
Opening a practice is mostly a matter of watching small monthly charges pile up. Carepatron’s free plan is a kindness in that first year. It has online booking, video calls, records and an AI scribe, for up to 100 appointments.

Once you need text reminders, two-way calendar sync or group notes, you’ll be on Plus. It’s $31 a month billed yearly, and was half that for the first year when we looked.

It’s a do-everything product, which means the scribe is one feature among dozens. If notes are your whole problem, a specialist will serve you better.`,
    good: ['A free plan you can open a practice with', 'Covers HIPAA on every plan, by its own account', 'Booking, video and notes under one roof'],
    less: ['Text and email reminders need a paid plan, and no-shows hurt most when you’re new', 'The scribe is one small part of a very large product'],
    prices: ['**Free:** 100 appointments and 1 GB of storage', '**Plus:** $31 a month billed yearly, or $15.50 in the first year with a promotion', '**Advanced:** $39 a month billed yearly, or $19.50 in the first year'],
  }),
  vendor('freed', {
    short: 'For psychiatrists and other prescribers',
    best: 'Medication visits, where codes and orders matter as much as the story',
    price: '$79 a month for unlimited notes',
    like: 'It learns your format from your own edits',
    body: `
Freed comes from medicine, and it shows, in a good way for some of you. If your day is 20-minute medication reviews, you need the dose, the side effects, the plan and the code, in the order you always write them. Freed picks up that order from your edits.

Diagnosis codes and the one-click push into a browser-based records system are both on Premier, at $119 a month or $104 billed yearly.

If you do 50-minute talking therapy, choose something further up this list. You’d be paying for medical features you’ll never open.`,
    good: ['Learns your format as you correct it', 'Codes, letters and records-system push on Premier', 'Free for residents and students'],
    less: ['Therapy isn’t its home ground', 'The features prescribers want most are on the most expensive plan'],
    prices: ['**Starter:** $39 a month, 40 notes', '**Core:** $79 a month, unlimited', '**Premier:** $119 a month, or $104 billed yearly'],
  }),
  sevawell({
    short: 'Ours. Keeps your client’s own words, and doesn’t guess how they looked',
    best: 'Therapists who get uneasy when software describes a client’s mood',
    price: 'The demo is free. There’s no price for clinical use yet',
    like: 'We made it, so we’ll stick to showing you what it does',
    body: `
Sevawell is ours. It’s last because **it isn’t ready for real clients yet**. It still needs an outside security check, signed health-privacy agreements and a review of its templates by practicing clinicians. If you want something for Monday’s sessions, pick from the seven above.

It’s here because we think therapy notes go wrong in particular ways, and we built it around those. To show you, we’ll use Priya, who is made up. She’s on session four, and she’s [in the demo](/demo/) if you’d like to follow along.`,
    more: [
      { kind: 'pains', items: [
        { pain: 'The note says “client appeared anxious”. You never said that.',
          text: `A microphone can’t see a face. So Sevawell is told not to describe mood, behavior or movement unless someone in the room said it out loud. If you noticed Priya was tearful, say so or type it in your own notes, and it’ll go in. If you didn’t, it won’t turn up on its own.

It holds back on risk, impressions and diagnosis in the same way. When nobody mentioned something the template asks for, the heading stays there and says “Not documented”.` },
        { pain: 'She said it perfectly, and the note turned it into mush.',
          text: `Priya tried a thought record three times that week. She said it “did slow things down”. A lot of software would file that as “client reports benefit from CBT techniques”, and the person vanishes.

Her Sevawell note reads: “Used the thought record three times and said it ‘did slow things down’.” It also has the detail you’d want next week. She’s sleeping about six hours, up from four and a half. The worry is still worst on Sundays. The plan is to keep the 6:30 wake time and put one enjoyable thing into Sunday evening.`,
          image: { src: '/app-shots/mental-note.webp', width: 1200, height: 1080, alt: 'Priya’s progress note in Sevawell, which says she used the thought record three times and said it “did slow things down”.' } },
        { pain: 'You want to jot something down without breaking the moment.',
          text: `There’s a space for your own notes at the top, with the live transcript below it. Type three words while she’s talking, and they feed into the draft along with the conversation. “Sunday = mum calls” is plenty.

If you work by video, you can record the tab your call is in together with your microphone. That part works in Chrome and Edge.`,
          image: { src: '/app-shots/own-notes.webp', width: 1200, height: 1400, alt: 'A clinician’s own typed notes in Sevawell, above the transcript of the session.' } },
        { pain: 'It’s session 12, and you’re trying to remember session 4.',
          text: `You can ask across every session you’ve saved. “When did her sleep start to improve?” brings back an answer with Priya’s own sentences quoted beneath it. Those quotes are copied out of the transcripts by code, so the AI has no chance to improve them. Where two sessions disagree, you see both with their dates.` },
        { pain: 'You’d like to send a follow-up, but email isn’t private.',
          text: `Sevawell can draft one. The subject line says nothing about health, in case somebody else sees the phone light up. It uses plain words and lists what you agreed to do next. Anything you wrote only for yourself is left out, and so are sensitive details the next steps don’t need. The greeting has a blank for the name.

Then it stops. It never sends an email. You read it, change it and send it from your own account, or you don’t.` },
        { pain: 'You can’t stop thinking about who else might read this.',
          text: `We think about it too. Our server doesn’t keep the recording. Your own browser holds an encrypted copy until the words are saved, in case something crashes, and then removes it. A company called AssemblyAI turns the sound into text, and we ask them to delete it afterwards. Notes and transcripts are encrypted in your own account, nobody else’s account can open them, and you can see a list of every time one was opened, changed or deleted. You can add a second sign-in step with an app on your phone. You can also download everything, or delete your account and the lot with it.

The note is written by Claude, from Anthropic, which may keep the text for up to 30 days. The agreements that real clients need with both companies aren’t signed yet, and that’s one of the main reasons we say “not yet”.` },
      ] },
      { kind: 'note', title: 'What Sevawell can’t do yet', text: `
- Be used with real clients. Please keep to role play for now.
- Tie progress to a treatment plan across months, the way Mentalyc does. The progress note has a goals section, and it fills in only what you said in that session.
- Suggest billing codes. We’ve left those out deliberately.
- Put the note into your records system. You copy it across.` },
    ],
    good: ['Keeps the client’s own words, in quotation marks', 'Won’t describe a mood nobody mentioned', 'Answers about past sessions come with exact quotes', 'No voiceprints, ever', 'You can try it without an account'],
    less: ['It isn’t ready for real clients, so it can’t be your scribe this month', 'If you bill insurance, Mentalyc will suit you far better', 'No treatment plan that carries over between sessions'],
    prices: ['**Demo:** free', '**Clinical use:** no price yet'],
  }),
];

export default {
  slug: 'ai-scribe-for-therapists',
  topic: 'notes',
  tag: '8 tools',
  date: '2027-01-04',
  title: '8 Best AI Scribes for Therapists in 2027',
  description: 'Eight AI scribes for therapy compared by the kind of practice you run: solo, group or insurance-based. Real prices, limits and privacy details.',
  dek: 'Therapy isn’t a sore throat. We compared eight AI scribes by the practice you run, and by what they do with the things your clients tell you.',
  cover: { alt: 'Line drawing of two armchairs facing each other, with a clipboard on one side and a padlock on the other.', tint: 'lilac', figures: [['clipboard', 258, 322, 430], ['padlock', 966, 330, 370], ['chairs', 610, 318, 570, true]] },
  body: [
    `
A client says the thing. The real thing, the one you’ve both been walking around since October. And some small, tired part of your brain thinks, “I need to remember how she put that.”

That’s the trouble with therapy notes. You write them at the end of the day, from memory, about hours that were full of feeling and short on facts. An AI scribe could help a lot. It could also write “client presented with flat affect” about someone it has never seen, which is a sentence that can follow a person around for years.

So we took our time with these. We read the plans, the limits and the privacy pages of seven AI scribes that therapists actually get recommended, and then added our own.`,
    { kind: 'note', title: 'Who’s writing this', text: 'We make Sevawell, which is number eight. It’s in early access and **isn’t ready for real clients yet**. It’s also the only one here we’ve used ourselves. What we say about the other seven comes from their own websites, read on January 2, 2027.' },
    '## The short version',
    { kind: 'quick', tools: null },
    `
## Which one fits your practice?

Forget the star ratings for a minute. What matters is how you get paid, and who you see.

- **You work alone and clients pay you directly.** Start with [Upheal](#upheal). It’s $39 a month for as many sessions as you like, and couples are included. If you’re just opening and money is tight, [Carepatron](#carepatron) is free for your first 100 appointments.
- **You bill insurance.** Go to [Mentalyc](#mentalyc). Notes that connect each session to a goal are what reviewers look for. Then count your weekly sessions, because its plans have limits.
- **You run a group practice.** Ask [Upheal](#upheal) and [Blueprint](#blueprint) for quotes, and ask both the same question: “When a clinician leaves, what happens to their notes?” You’ll learn a lot from how long the answer takes.
- **You’re already on SimplePractice.** Try [its own Note Taker](#simplepractice) for the free 30 days before you look anywhere else.
- **You prescribe.** Look at [Twofold](#twofold) and [Freed](#freed).

## What is an AI scribe for therapists?

It’s a tool that listens to a session, or to you talking about it afterwards, and drafts your progress note. You read it, fix it and sign it. Most can write in the usual formats, such as SOAP (subjective, objective, assessment, plan) or DAP (data, assessment, plan).

It’s worth being clear about which notes we mean. A progress note is part of the client’s record. Psychotherapy notes, the private ones you keep separately with your own thoughts, have [extra protection under HIPAA](https://www.hhs.gov/hipaa/for-professionals/faq/2088/does-hipaa-provide-extra-protections-mental-health-information-compared-other-health.html). Scribes are for the first kind. Keep the second kind to yourself.

## What to look for

- **Does it make up what it can’t see?** Mood, eye contact and posture are all invisible to a microphone. Ask the tool for a mental status exam after a session in which nobody described one, and see what it does. It’s the quickest test there is.
- **Does it keep their words?** One good quotation is worth a paragraph of summary.
- **What happens to the recording and the transcript?** They’re two different things, and plenty of tools delete one and keep the other.
- **Who do you see?** Couples, children and groups often sit on a higher plan. Check before you fall for the price.
- **Can a client say no?** You’ll need a way of working that’s just as good on the days you don’t record. Dictating a summary afterwards is the usual answer.

## The 8 best AI scribes for therapists

Here we go.`,
    ...tools,
    '## All eight side by side',
    { kind: 'table', label: 'The eight scribes compared', head: ['Tool', 'Best for', 'Price a month', 'Couples and families', 'Recordings'], rows: [
      ['Upheal', 'Solo practice', '$39', 'Yes', 'Deleted by default'],
      ['Mentalyc', 'Insurance', '$14.99 to $99.99, billed yearly', 'From $59.99', 'Deleted once the note is ready'],
      ['Blueprint', 'Prep and letters', '$69 or $129', 'Ask', 'Deleted after transcription'],
      ['SimplePractice', 'People already on it', '$84 with Starter', 'Ask', 'Ask'],
      ['Twofold', 'One simple plan', '$49 billed yearly', 'Ask', 'Not saved to its storage'],
      ['Carepatron', 'New practices', 'Free, then $31 billed yearly', 'Group notes on Plus', 'Ask'],
      ['Freed', 'Prescribers', '$79', 'Ask', 'Says it doesn’t store them'],
      ['Sevawell', 'Role play, for now', 'Free demo', 'Name each speaker yourself', 'Not kept on our server'],
    ] },
    `
“Ask” means we couldn’t find a clear answer on the company’s own pages. That’s worth an email before you record anybody.

## How to bring it up with a client

This is the part people dread, and it usually goes better than they fear. Keep it short, and make “no” easy.

> “I’d like to use a tool that listens and drafts my notes, so I’m not writing while you’re talking. I check everything it writes. The recording gets deleted. If you’d rather not, that’s completely fine, and nothing about our work changes.”

Then put it in writing, in your consent form, along with the name of the company. Ask again if something changes. And have a plan for the client who says yes in January and no in March, because that will happen, and it’ll often be for a very good reason.

## The bottom line

A therapy note has one job that no other note has, which is to be fair to someone who told you the truth. Choose the tool that leaves things out when it isn’t sure.

For most solo therapists that’s a trial of Upheal. If insurance pays you, it’s Mentalyc. And whichever you pick, read the first ten notes as though your client were going to read them too. One day they might.

If notes aren’t really the problem, and it’s the back-and-forth of finding a time, our [guide to patient scheduling software](/blog/patient-scheduling-software/) is next door. For tools outside therapy, see [the best AI note takers for clinicians](/blog/ai-note-taker-for-clinicians/).`,
    '## Questions therapists ask',
    { kind: 'faq', items: [
      ['Is it ethical to use an AI scribe in therapy?', 'It can be, if your client knows and agrees, you check every note, and the company has signed a business associate agreement with you. Your licensing board or professional body may have its own guidance, so look there as well.'],
      ['Do I have to record the session?', 'No. Upheal, Mentalyc, Blueprint and SimplePractice can all make a note from your dictated summary. Many therapists start that way, and some stay there.'],
      ['Which AI scribe is best for couples therapy?', 'Upheal includes couples and families in its $39 plan. Mentalyc supports them from the Pro plan, at $59.99 a month billed yearly.'],
      ['Can a client ask to see the note?', 'In the US, clients generally have a right to see their records, and progress notes are part of them. Write, and edit, with that in mind.'],
      ['Can I use Sevawell with clients now?', 'Not yet. Please keep it to role play until the security check and privacy agreements are finished. [The demo](/demo/) has a made-up therapy session you can read today.'],
    ] },
  ].map((part) => (part.kind === 'quick' ? { ...part, tools } : part)),
};
