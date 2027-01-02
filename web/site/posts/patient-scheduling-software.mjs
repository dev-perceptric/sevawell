import { sevawell, vendor } from './vendors.mjs';

const tools = [
  vendor('jane', {
    short: 'The best all-rounder for allied health',
    best: 'Physio, chiropractic, massage and multi-discipline clinics',
    price: 'From $59 a month for 20 appointments, or $79 for unlimited',
    like: 'Free text reminders from the $79 plan up, with no per-message meter running',
    body: `
Jane understands that a clinic is a building with people in it. It books one-to-one visits, groups and classes, across as many locations as you have, through a booking site with your own branding. Move up to Thrive and it also manages rooms and equipment, so two people don’t both end up planning to use the one treatment table with the good headrest.

Look hard at the smallest plan. Balance is $59 a month and stops at 20 appointments, which is about five a week. It’s for someone with a foot still in another job. For everybody else, Jane starts at $79.

Automatic waitlists are on Thrive, at $99. If late cancellations are what’s costing you, that extra $20 could be earned back with one filled slot.`,
    good: ['Free text reminders on Practice and Thrive, where your region supports them', 'Online booking on every plan, for any number of locations', 'Help from real people by phone, chat and email on every plan', 'They’ll bring your old data across for free'],
    less: ['Balance stops at 20 appointments a month, so you may outgrow it in spring', 'Rooms, waitlists and self check-in all need the $99 plan'],
    prices: ['**Balance:** $59 a month, one practitioner, 20 appointments', '**Practice:** $79 a month with one full-time practitioner, then $35 for each extra one, or $17.50 part-time', '**Thrive:** $99 a month, then $40 or $20', '**AI Scribe:** $15 a month per practitioner, with five free notes'],
  }),
  vendor('simplepractice', {
    short: 'For therapists in private practice',
    best: 'Solo therapists who want to approve each new client first',
    price: 'From $49 a month. Reminders start at $79',
    like: 'New people *request* a time, so nobody lands in your diary unannounced',
    body: `
In most of healthcare, an online booking is good news. In therapy it can be a surprise, because you may want a word before you say yes to someone. SimplePractice is built around requests. Someone asks for a time, you look at their answers to your screening questions, and then you accept, or you don’t.

Now the awkward bit. Online requests are on the $49 Starter plan, and appointment reminders aren’t. They begin on Essential, at $79, and so does calendar sync. A scheduling tool without reminders is half a scheduling tool, so treat $79 as the real price.

You get the rest of a practice around it too, with notes, billing, video calls and a client portal on every plan.`,
    good: ['You approve requests before they become appointments', 'Screening questions before the first visit', 'Video calls, notes and payments on every plan', 'A 30-day free trial'],
    less: ['No reminders on the cheapest plan', 'Group appointments need the $99 plan'],
    prices: ['**Starter:** $49 a month', '**Essential:** $79 a month, with reminders and calendar sync', '**Plus:** $99 a month, and other clinicians from $74 each', 'New accounts had 50% off for three months when we looked'],
  }),
  vendor('carepatron', {
    short: 'The best free plan',
    best: 'New practices with more hope than budget',
    price: 'Free up to 100 appointments, then $31 a month billed yearly',
    like: 'Real online booking without paying a thing',
    body: `
Free plans in healthcare software often turn out to be a login screen with ambitions. Carepatron’s has online booking, video calls, online payments and even an AI scribe, for any number of clients and up to 100 appointments.

You’ll hit the limits in a sensible order. First you’ll want text reminders, which are on Plus. Then you’ll want your personal calendar and your work calendar to stop disagreeing, and two-way sync is on Plus as well.

With so much in one product, setting it up takes an evening or two. Put the kettle on.`,
    good: ['Online booking and payments for free', 'Video calls included', 'Unlimited clients on every plan'],
    less: ['Reminders and calendar sync are on the paid plan, and you’ll miss both quickly', 'It does a lot, so it takes time to learn'],
    prices: ['**Free:** 100 appointments and 1 GB of storage', '**Plus:** $31 a month for each user, billed yearly, or $15.50 in the first year with a promotion', '**Advanced:** $39 a month for each user, or $19.50 in the first year'],
  }),
  vendor('nexhealth', {
    short: 'For dental and busy medical practices',
    best: 'Practices with a front desk and an existing records system',
    price: 'Not published. You pick the parts you want and ask for a quote',
    like: 'A cancelled slot gets offered to the people waiting for one',
    body: `
It’s 8:10, and the 9:00 has just cancelled. At most practices somebody now starts ringing down a list. NexHealth works through that list for you, and says it takes 16 minutes to fill a last-minute cancellation. That’s the company’s own figure, so ask to see how it’s counted, but it’s the right thing to be counting.

Patients can book from your website or from Google Maps, and the appointment is written back into the records system you already use. That write-back is why practices pay for it. Your front desk isn’t typing everything twice.

It’s sold in parts, such as scheduling, forms, messages and payments. Sensible, though it also means that the price depends on a conversation.`,
    good: ['Fills cancellations from your waitlist', 'Booking from Google Maps as well as your website', 'Reads from and writes to your existing records system', 'No cancellation fees'],
    less: ['There’s no public price, so you can’t compare it tonight', 'A yearly contract needs 90 days’ notice to stop, so put it in your calendar'],
    prices: ['**All packages:** ask for a quote, billed monthly or yearly'],
  }),
  vendor('acuity', {
    short: 'For a simple solo practice that wants payments and forms',
    best: 'Coaches, dietitians and cash-pay practices with simple needs',
    price: 'From $16 a month. The plan with a BAA is $55. All billed yearly',
    like: 'Deposits, intake questions and packages, without buying a whole records system',
    body: `
Acuity is a proper booking tool that isn’t trying to be your medical record. People pick a time, fill in your questions and pay a deposit, all on one page. On Standard you also get text reminders and a waitlist for $27 a month.

But read this line twice if you’re in the US and you’re covered by HIPAA. The signed agreement, called a BAA, is only on Premium at $55 a month. The $16 price in the adverts isn’t your price. If you take patients’ names and reasons for visiting, you need the top plan.

At $55 you’re close to what a full practice system costs, so compare it with Jane and SimplePractice before you commit.`,
    good: ['Payments and deposits on every plan', 'Text reminders and a waitlist from Standard up', 'Your own intake questions on every plan', 'Seven-day trial with no card'],
    less: ['HIPAA-covered practices need the most expensive plan', 'It doesn’t keep clinical records, so you’ll need something else for notes'],
    prices: ['**Starter:** $16 a month, one calendar', '**Standard:** $27 a month, up to six calendars, text reminders and a waitlist', '**Premium:** $55 a month, up to 36 calendars and the BAA', 'All are prices per month when billed yearly'],
  }),
  vendor('calcom', {
    short: 'For digital health teams with a developer',
    best: 'Health startups and groups of 15 or more',
    price: 'Free for one person. HIPAA cover depends on your plan',
    like: 'It tells you in plain numbers what the BAA costs',
    body: `
Cal.com is a scheduling engine with a good front door. If you’re building a care service of your own, and bookings need to happen inside your product, this is the one your developer will ask for.

We like its [HIPAA page](https://cal.com/hipaa), which says what a BAA costs out loud. It’s included for Organizations with 15 or more users. Below that it’s $300 a month extra. So a team of three on the $12 plan would pay $36 for the software and $300 for the paperwork. A team of 15 pays $420 with the agreement included.

A solo clinician should walk past. The free plan is generous for a consultant, and it doesn’t come with the agreement you need.`,
    good: ['Publishes its BAA price, which hardly anybody does', 'Free for one person, with unlimited booking links', 'Very flexible if you have someone technical', 'Will bring your Calendly set-up across in one click'],
    less: ['$300 a month for a BAA on a small team is steep', 'There’s no clinical side, so no chart, no intake record and no notes'],
    prices: ['**Individuals:** free', '**Teams:** $12 a month per user, billed yearly', '**Organizations:** $28 a month per user, billed yearly', '**BAA:** $300 a month below 15 Organizations users, and included above that'],
  }),
  vendor('calendly', {
    short: 'For everything that isn’t a patient',
    best: 'Meetings with colleagues, suppliers and job candidates',
    price: 'Free, or from $18 a month billed yearly with its note taker',
    like: 'Everybody already knows how to use it',
    body: `
You were going to ask about Calendly, so here it is. It’s lovely. It’s fast, and your patients have probably booked a haircut with something just like it.

We couldn’t find a BAA offer on its pricing page or its security page on January 2, 2027. If HIPAA applies to you, don’t send patients there unless Calendly has given you a signed agreement. A name beside “new patient, cardiology” is health information.

Also, mind the note taker that comes with the newer plans. It was made for business meetings. Don’t let it wander into a patient visit.`,
    good: ['The quickest set-up on this list', 'A free plan for one kind of meeting', 'Reminders and payments on paid plans'],
    less: ['No BAA that we could find, so it’s the wrong place for US patient bookings', 'Nothing about it is made for clinics'],
    prices: ['**Free:** one event type and one calendar', '**Standard Plus:** $18 a month per person billed yearly, or $24 monthly, with the note taker', '**Teams Plus:** $24 a month per person billed yearly, or $32 monthly, with the note taker'],
  }),
  sevawell({
    short: 'Ours. A booking link and a note taker in the same place',
    best: 'Solo clinicians who want a simple booking link beside their notes, once it’s ready',
    price: 'No price yet, because it isn’t open for clinical use',
    like: 'We’ll show you the whole thing, then tell you what’s missing',
    body: `
This one’s ours. We only finished scheduling this month, and **Sevawell isn’t ready for real patients yet**, so it goes last. It also lacks things the others do well, text reminders above all. There’s a list further down, and we’d read that before the nice part.

Here’s how it works today. The screenshots are from our own copy, set up for a made-up physio called Maya Chen. Scheduling isn’t in the public demo yet.`,
    more: [
      { kind: 'pains', items: [
        { pain: 'You rang at 12:10. They rang back at 2:40. You were with someone.',
          text: `So there’s one link, and it works at 11 at night. The patient picks a visit, picks a day, picks a time, then types a name and an email. That’s the whole form. They don’t make an account, or choose a password they’ll have forgotten by spring.

The times come from your real Google or Outlook calendar. If you put the dentist in on Thursday at 2, Thursday at 2 is gone. The patient only ever sees which times are free, and never what the others are.`,
          image: { src: '/blog-pics/booking-times.webp', width: 1440, height: 1200, alt: 'Sevawell’s booking page for Maya Chen, PT. January 2027 with the free days in green, and a list of times on Monday January 4.' } },
        { pain: 'Somebody booked a 20-minute follow-up. It’s a new patient with a shoulder, a hip and a folder.',
          text: `You set up your own kinds of visit, up to ten of them, and patients choose one first. Each has a name in your words, a length from 15 minutes to two hours, and a switch for video. Maya has “First visit” at 45 minutes, “Follow-up” at 30 and “Exercise check by video” at 20.

There’s also a short welcome at the top, up to 300 characters. Maya’s says: “Parking is free behind the building. Please wear shorts if it is about your knee.” One sentence like that can save you the same phone call every day.`,
          image: { src: '/blog-pics/booking-setup.webp', width: 1440, height: 1262, alt: 'Setting up visits in Sevawell: a booking link to copy, and three visit types with their lengths and a video switch.' } },
        { pain: 'A booking appeared at 8:55 for 9:00.',
          text: `You choose how soon people can book. It can be any free time, or 2, 4 or 12 hours ahead, or anything from a day to a week. You also choose how far ahead they can look, from 7 days to 90.

Then there’s the gap. Ask for 10 minutes of free time around each visit, and nobody can book you back to back. It’s the difference between finishing a note and carrying six of them home.

Hours are set for each day. Maya works until five on most days, until one on Fridays, and she’s closed on Wednesdays.`,
          image: { src: '/blog-pics/booking-rules.webp', width: 1440, height: 1488, alt: 'Hours for each day in Sevawell, with Wednesday closed and Friday ending at one. Below are the booking rules: one day ahead, 30 days ahead and a 10 minute gap.' } },
        { pain: '“Hi, can I move my Tuesday?” Five messages later, it’s moved.',
          text: `The visit goes straight into your own calendar, and your calendar sends the patient an invitation. Inside it is a private link where they can move the visit or cancel it. The old time opens up for somebody else, your calendar changes, and nobody had to ring anybody.

If two people go for the same slot at the same moment, one gets it, and the other is asked to choose another time.` },
        { pain: 'Your booking form knows more about patients than it should.',
          text: `Ours asks for two things, a name and an email. It doesn’t ask why they’re coming. The name box won’t accept links or phone numbers either, which keeps spam out of your calendar.

Booking pages are hidden from search engines. Details are stored encrypted, and Sevawell clears them about a week after the visit. The copy in your own calendar stays there.` },
        { pain: 'The visit is over, and now you have to find the note, name the note and start the note.',
          text: `Today’s visits are on your Sevawell home page, and each one starts its own note with a click. You talk, it drafts, you check. Gaps in the draft say “Not documented”, so you can see what’s missing. There’s much more about that side of it in our [guide to AI note takers](/blog/ai-note-taker-for-clinicians/#sevawell).` },
      ] },
      { kind: 'note', title: 'What Sevawell scheduling can’t do yet', text: `
- Send text reminders. Your calendar’s own emails are all there is, and for many clinics that settles it.
- Take a payment or a deposit.
- Keep a waitlist, send intake forms, or book repeat visits and groups.
- Handle a team. It’s one clinician, one link.
- Work without a Google or Outlook calendar. A service called Zernio makes that connection, so you’ll see its name when you sign in.
- Be used for real patients. Practice bookings only, for now.` },
    ],
    good: ['Patients book with a name and an email, and no account', 'Free times come from your own calendar', 'Breathing room between visits is one setting', 'Patients can move or cancel without calling', 'The visit and its note are in the same place'],
    less: ['It isn’t ready for real patients', 'No text reminders, so it does less about no-shows than Jane or NexHealth', 'No payments, waitlist or intake forms', 'For one clinician only'],
    prices: ['**Practice use:** free', '**Clinical use:** no price yet'],
  }),
];

export default {
  slug: 'patient-scheduling-software',
  topic: 'scheduling',
  tag: '8 tools',
  date: '2027-01-04',
  title: '8 Best Patient Scheduling Software Tools in 2027',
  description: 'Eight patient scheduling tools compared, from Jane and NexHealth to Acuity and Calendly, with the plan that really includes reminders and a BAA.',
  dek: 'The advertised price is often missing the two things a clinic needs. We read the plans and found where the reminders and the BAA really are.',
  cover: { alt: 'Line drawing of a month on a calendar with one day standing up as a booked visit, beside a laptop and a medical bag.', tint: 'green', figures: [['laptop', 208, 322, 400], ['medkit', 1000, 330, 380], ['calendar', 606, 312, 560]] },
  body: [
    `
Here’s a small tragedy in four voicemails. A patient calls at lunch, when your desk is at lunch. You call back at 2:40, when they’re in a meeting. They call at 5:15. You call at 9. By Thursday they’ve found somebody with a booking link.

Phone tag is the most boring problem in healthcare, and one of the most expensive. Scheduling software fixes a good part of it. At the Mayo Clinic, when parents could book their children’s check-ups online, [29.5% of that activity happened outside office hours](https://medinform.jmir.org/2021/3/e23450), when nobody would have picked up anyway.

But the price on the front page is often missing a piece. Sometimes it’s reminders. Sometimes it’s the HIPAA paperwork. So we went plan by plan through seven tools to find where those two are hiding, and then added the one we make.`,
    { kind: 'note', title: 'Who’s writing this', text: 'We make Sevawell, which is number eight. Its scheduling is brand new and **isn’t ready for real patients yet**. It’s the only one here we’ve used ourselves. Everything about the other seven comes from their own websites, read on January 2, 2027.' },
    '## The short version',
    { kind: 'quick', tools: null },
    `
And the two plans nobody mentions in the adverts:

- **If you need reminders:** that’s Jane at $79, SimplePractice at $79, Carepatron at $31 or Acuity at $27 for texts.
- **If you need a BAA** (the agreement HIPAA asks for): Acuity only has it at $55, and a small team on Cal.com pays $300 a month extra.

## What is patient scheduling software?

It’s the part of your clinic that answers “when can you see me?” At its simplest it’s a page with your free times on it. At its biggest it runs the front desk, with reminders, forms, insurance checks, waitlists and payments.

Most people shopping for it need something in the middle. They also tend to buy too big. A solo dietitian doesn’t need insurance checks. A dental practice with four chairs really, really doesn’t want a page with free times and nothing else.

## What to look for

- **Can people book without you?** And without an account. Each extra step loses somebody, and it’s usually the somebody who was nervous about coming.
- **Which plan has reminders?** Forgotten visits are the easiest no-shows to prevent. Check whether texts are included or charged for.
- **Will they sign a BAA, and on which plan?** In the US, a name next to a type of appointment is health information. If the company handles it for you, you need the agreement.
- **Who gets to say yes?** Instant booking suits physio follow-ups. Therapists often want to approve a new person first.
- **Can you protect your day?** Look for minimum notice, gaps between visits, and different lengths for different visits. Without them, online booking will cheerfully ruin your Tuesday.
- **Does it talk to the calendar you actually use?** One-way sync means you’ll be double-booked by your own dentist.

## The 8 best patient scheduling tools

Right, on to the list.`,
    ...tools,
    '## All eight side by side',
    { kind: 'table', label: 'The eight scheduling tools compared', head: ['Tool', 'Best for', 'Lowest price', 'Reminders', 'Payments'], rows: [
      ['Jane', 'Allied health', '$59 a month', 'Email on all, texts from $79', 'Yes'],
      ['SimplePractice', 'Therapists', '$49 a month', 'From $79', 'Yes'],
      ['Carepatron', 'New practices', 'Free', 'From $31, billed yearly', 'Yes'],
      ['NexHealth', 'Dental and medical', 'Ask', 'Yes, with Communications', 'Yes, as an extra part'],
      ['Acuity', 'Simple solo practice', '$16 a month, billed yearly', 'Email on all, texts from $27', 'Yes'],
      ['Cal.com', 'Teams with a developer', 'Free', 'Email and text', 'Yes'],
      ['Calendly', 'Non-patient meetings', 'Free', 'On paid plans', 'On paid plans'],
      ['Sevawell', 'Practice use, for now', 'No price yet', 'Calendar invitation only', 'No'],
    ] },
    `
## Will online booking mean more no-shows?

It’s a fair worry. Booking is easy, so not turning up might be easy too. In that same [Mayo Clinic study](https://medinform.jmir.org/2021/3/e23450), 3.07% of self-booked visits were no-shows, against 4.12% of the ones booked by staff. The difference was too small to rule out chance, so nobody should tell you online booking *cures* no-shows. It didn’t make them worse there, though, and that was the fear.

It was one clinic system, and the visits were children’s check-ups. Watch your own numbers for the first two months.

## Set it up without regretting it

1. **Start with one kind of visit.** Follow-ups are safest. Leave first visits on the phone for two weeks and see how it goes.
2. **Add a gap before you need one.** Ten minutes is a good start. It’s much easier to remove later than to claw back.
3. **Ask for a day’s notice.** You can always loosen it.
4. **Book yourself.** Use your phone, on the bus, with one thumb. If you sigh, your patients will too.
5. **Keep the phone.** Some people will always want to call, and they’re often the ones who most need to be seen.

## The bottom line

If you run a physio or allied health clinic, start with Jane. Therapists should look at SimplePractice first. If you’re brand new, open a free Carepatron account this evening. Dental and medical practices with a front desk should get a NexHealth quote, and ask how those 16 minutes are counted.

Sevawell is for later. We’re building it for the clinician who works alone and wants the booking and the note to live in one place, and we’ll say so here when it’s ready. Until then, you can see the note-taking half in [the demo](/demo/), or read about [AI note takers for clinicians](/blog/ai-note-taker-for-clinicians/).`,
    '## Questions people ask',
    { kind: 'faq', items: [
      ['What’s the best free patient scheduling software?', 'Carepatron’s free plan covers online booking, video calls and payments for up to 100 appointments. Cal.com is free for one person as well, but its BAA costs extra.'],
      ['Is Calendly HIPAA compliant?', 'We couldn’t find a BAA offer on Calendly’s pricing or security pages on January 2, 2027. If HIPAA applies to you, don’t use it for patient bookings without a signed agreement from Calendly.'],
      ['Do I need a BAA just for booking?', 'In the US, usually yes. A patient’s name together with the kind of visit is health information, so a company that stores it for you would normally need to sign one. Your compliance adviser can confirm it for your practice.'],
      ['How much does patient scheduling software cost?', 'Most solo practices pay between $31 and $99 a month for something with reminders. Larger front-desk systems, such as NexHealth, give you a quote.'],
      ['Does Sevawell send text reminders?', 'No, not yet. The patient gets a calendar invitation by email, with a private link to move or cancel. If texts matter to you, Jane, Carepatron and NexHealth all have them.'],
    ] },
  ].map((part) => (part.kind === 'quick' ? { ...part, tools } : part)),
};
