import { sevawell, vendor } from './vendors.mjs';

const tools = [
  vendor('jane', {
    short: 'is a practice management platform, best for allied health clinics.',
    best: 'Physiotherapy, chiropractic, massage and multi-discipline clinics',
    price: 'Starts at $59 a month for 20 appointments, or $79 for unlimited',
    like: 'Text reminders are free from the $79 plan up',
    body: `
Jane is a practice management platform for health and wellness clinics. It covers online booking, charting and billing for clinics with one or more practitioners and locations.

Clinics with several practitioners have to manage different schedules, services and rooms. Jane supports one-to-one visits, groups and classes across any number of locations, with a branded booking site. The Thrive plan also manages rooms and equipment, which helps prevent two bookings for the same space.

The Balance plan costs $59 a month and is limited to 20 appointments a month, or about five a week. Most clinics will need Practice at $79.

Automatic waitlists are only on Thrive, at $99 a month. Consider it if late cancellations are a regular problem.`,
    good: ['Free text reminders on Practice and Thrive, in supported regions', 'Online booking on every plan, for any number of locations', 'Phone, chat and email support on every plan', 'Free import of your existing data'],
    less: ['Balance is limited to 20 appointments a month', 'Room booking, waitlists and self check-in require Thrive'],
    prices: ['**Balance:** $59 a month for one practitioner and 20 appointments', '**Practice:** $79 a month with one full-time practitioner, then $35 for each additional one, or $17.50 part-time', '**Thrive:** $99 a month, then $40 for each additional practitioner, or $20 part-time', '**AI Scribe:** $15 a month per practitioner, with five free notes'],
  }),
  vendor('simplepractice', {
    short: 'is a practice management platform, best for therapists in private practice.',
    best: 'Therapists who want to approve new clients before booking them',
    price: 'Starts at $49 a month, or $79 with reminders',
    like: 'Clients request a time, and you approve it',
    body: `
SimplePractice is a practice management platform for health and wellness professionals. It includes online booking, records, billing, video calls and a client portal.

Therapists often need to check whether a new client is a good fit before the first appointment. In SimplePractice, a client requests a time and answers your screening questions. You then accept or decline the request.

Appointment reminders and calendar sync are not included in the $49 Starter plan. They start on Essential, which costs $79 a month. If you need reminders, use $79 as the starting price when you compare it with other tools.`,
    good: ['You approve requests before they become appointments', 'Screening questions for new clients', 'Video calls, notes and payments on every plan', '30-day free trial'],
    less: ['Reminders and calendar sync are not on the Starter plan', 'Group appointments require the $99 plan'],
    prices: ['**Starter:** $49 a month', '**Essential:** $79 a month, with reminders and calendar sync', '**Plus:** $99 a month, with additional clinicians from $74 each', 'New accounts had 50% off for three months on January 2, 2027'],
  }),
  vendor('carepatron', {
    short: 'is a practice management platform, best for new practices that need a free plan.',
    best: 'New practices with a small budget',
    price: 'Free for up to 100 appointments, then $31 a month billed yearly',
    like: 'The free plan includes online booking and payments',
    body: `
Carepatron is a practice management platform for health professionals. It includes online booking, video calls, records, payments and an AI scribe.

New practices need booking software before they have a steady income. Carepatron’s free plan includes online booking, video calls and online payments for an unlimited number of clients and up to 100 appointments.

Text reminders and two-way calendar sync are on the Plus plan, which costs $31 a month billed yearly. Most practices will need both as they grow.

Carepatron has many features, so setup takes longer than it does with a simple booking tool such as Acuity.`,
    good: ['Online booking and payments on the free plan', 'Video calls included', 'Unlimited clients on every plan'],
    less: ['Text reminders and two-way calendar sync require a paid plan', 'Takes longer to learn than a simple booking tool'],
    prices: ['**Free:** 100 appointments and 1 GB of storage', '**Plus:** $31 a month per user, billed yearly, or $15.50 in the first year with a promotion', '**Advanced:** $39 a month per user, billed yearly, or $19.50 in the first year with a promotion'],
  }),
  vendor('nexhealth', {
    short: 'is a patient engagement platform, best for dental and medical practices.',
    best: 'Dental and medical practices with a front desk and an existing records system',
    price: 'Custom pricing, not published',
    like: 'It offers cancelled appointments to patients on the waitlist',
    body: `
NexHealth is a patient engagement platform for dental and medical practices. It adds online booking, reminders, forms, messages and payments to the records system you already use.

Late cancellations leave gaps in the schedule, and staff have to call patients to fill them. NexHealth contacts patients on the waitlist automatically. It says it takes 16 minutes to fill a last-minute cancellation. This is the company’s own figure, so ask how it is measured.

Patients can book from your website or Google Maps. NexHealth writes the appointment to your records system, so staff do not have to enter it again.

Features are sold in separate parts, and pricing is not public. You need to contact sales to compare the cost.`,
    good: ['Fills cancelled appointments from a waitlist', 'Booking from your website and Google Maps', 'Reads from and writes to your existing records system', 'No cancellation fees'],
    less: ['No public pricing', 'Yearly contracts require 90 days’ notice to cancel', 'More than most solo practices need'],
    prices: ['**All packages:** custom pricing, billed monthly or yearly'],
  }),
  vendor('acuity', {
    short: 'is an appointment scheduling tool, best for simple practices that take payments when booking.',
    best: 'Dietitians, coaches and cash-pay practices with simple booking needs',
    price: 'Starts at $16 a month, or $55 with a BAA, billed yearly',
    like: 'Deposits and intake questions are included on every plan',
    body: `
Acuity Scheduling is an appointment scheduling tool for small businesses, including health practices. Clients choose a time, answer your questions and pay a deposit on one page.

Some practices need online booking and payments but do not need a full records system. Acuity covers these on every plan. The Standard plan adds text reminders and a waitlist for $27 a month.

Practices covered by HIPAA should check the plan carefully. Acuity only offers a BAA on Premium, which costs $55 a month. At that price, compare it with Jane and SimplePractice, which also include clinical records.`,
    good: ['Payments and deposits on every plan', 'Intake questions on every plan', 'Text reminders and a waitlist from Standard up', 'Seven-day free trial with no card required'],
    less: ['The BAA is only available on the most expensive plan', 'Does not include clinical records'],
    prices: ['**Starter:** $16 a month for one calendar', '**Standard:** $27 a month for up to six calendars, text reminders and a waitlist', '**Premium:** $55 a month for up to 36 calendars and a BAA', 'All prices are per month, billed yearly'],
  }),
  vendor('calcom', {
    short: 'is a scheduling platform, best for digital health teams with a developer.',
    best: 'Health startups and organizations with 15 or more users',
    price: 'Free for one person, then $12 a month per user billed yearly',
    like: 'It publishes the price of its BAA',
    body: `
Cal.com is a scheduling platform that teams can use on its own or build into their own product. It is a general tool and is not designed only for healthcare.

Digital health companies often need booking inside their own app. Cal.com is flexible enough for this if you have a developer.

Its [HIPAA page](https://cal.com/hipaa) states the cost of a BAA clearly. It is included for Organizations with 15 or more users. Smaller teams pay an additional $300 a month. A team of three on the $12 plan would pay $36 for the software and $300 for the BAA.

This makes Cal.com a poor fit for most solo clinicians who are covered by HIPAA. The free plan does not include a BAA.`,
    good: ['Public BAA pricing', 'Free plan with unlimited booking links for one person', 'Flexible for teams with a developer', 'One-click import from Calendly'],
    less: ['A BAA costs an additional $300 a month for small teams', 'No clinical records or notes'],
    prices: ['**Individuals:** free', '**Teams:** $12 a month per user, billed yearly', '**Organizations:** $28 a month per user, billed yearly', '**BAA:** $300 a month with fewer than 15 Organizations users, and included above that'],
  }),
  vendor('calendly', {
    short: 'is a meeting scheduling tool, best for meetings that do not involve patients.',
    best: 'Meetings with colleagues, suppliers and job candidates',
    price: 'Free, then $18 a month billed yearly',
    like: 'It is quick to set up',
    body: `
Calendly is a meeting scheduling tool for businesses. You share a link, and the other person picks a free time from your calendar.

We include Calendly because many clinicians already know it. It works well for internal and business meetings.

We do not recommend it for patient bookings in the US. We could not find a BAA offer on its pricing or security pages on January 2, 2027. A patient’s name together with a type of appointment is health information. If HIPAA applies to you, do not use Calendly for patients without a signed agreement.

Its paid plans include an AI note taker. It is made for business meetings and should not be used for patient visits.`,
    good: ['Quick to set up', 'Free plan for one type of meeting', 'Reminders and payments on paid plans'],
    less: ['We could not find a BAA offer', 'No features designed for clinics'],
    prices: ['**Free:** one event type and one calendar', '**Standard Plus:** $18 a month per person billed yearly, or $24 month to month, with the note taker', '**Teams Plus:** $24 a month per person billed yearly, or $32 month to month, with the note taker'],
  }),
  sevawell({
    short: 'is a scheduling and AI note tool for clinicians, made by us. It is not ready for real patients yet.',
    best: 'Solo clinicians who want booking and notes in one place, once it is ready',
    price: 'No price has been set for clinical use',
    like: 'Each booked visit can start its own note',
    body: `
Sevawell is a scheduling and AI note tool for clinicians. Patients book a visit from a link, and the clinician can record the visit and draft the note in the same app. Scheduling is designed for one clinician who uses Google Calendar or Outlook.

Sevawell is our product. Scheduling was added this month, and **Sevawell is not ready for real patients yet**. It also lacks several features that other tools on this list have, including text reminders.

The sections below list common scheduling problems and what Sevawell does about each one. The screenshots show a made-up physiotherapist, Maya Chen. Scheduling is not in the public demo yet.`,
    more: [
      { kind: 'pains', items: [
        { pain: 'Booking by phone takes several calls',
          text: `**The problem:** Patients call when you are with someone else, and they may not be free when you call back.

**What Sevawell does:** It gives you one booking link. The patient chooses a visit type, a day and a time, and then enters a name and an email address. They do not need an account.

Available times come from your Google or Outlook calendar. If you add a personal appointment on Thursday at 2:00, that time is no longer offered. Patients only see which times are free. They cannot see your other appointments.`,
          image: { src: '/blog-pics/booking-times.webp', width: 1440, height: 1200, alt: 'Sevawell’s booking page for Maya Chen, PT. January 2027 with the free days in green, and a list of times on Monday January 4.' } },
        { pain: 'Patients book the wrong type of visit',
          text: `**The problem:** A new patient who books a short follow-up does not get enough time, and the next visits run late.

**What Sevawell does:** You can create up to ten visit types. Each has a name, a length from 15 minutes to two hours and a video option. In the example, “First visit” is 45 minutes, “Follow-up” is 30 minutes and “Exercise check by video” is 20 minutes.

You can also add a welcome message of up to 300 characters. Use it for information that patients often ask about, such as parking or what to wear.`,
          image: { src: '/blog-pics/booking-setup.webp', width: 1440, height: 1262, alt: 'Setting up visits in Sevawell: a booking link to copy, and three visit types with their lengths and a video switch.' } },
        { pain: 'Online booking can fill the day without breaks',
          text: `**The problem:** Without limits, patients can book at short notice or back to back, which leaves no time for notes.

**What Sevawell does:** It has four controls.

- **Minimum notice:** any free time, 2, 4 or 12 hours ahead, or from one day to one week ahead.
- **Booking window:** how far ahead patients can book, from 7 to 90 days.
- **Gap between visits:** free time kept around each visit, such as 10 minutes.
- **Working hours:** set separately for each day. In the example, Friday ends at 1:00 and Wednesday is closed.`,
          image: { src: '/blog-pics/booking-rules.webp', width: 1440, height: 1488, alt: 'Hours for each day in Sevawell, with Wednesday closed and Friday ending at one. Below are the booking rules: one day ahead, 30 days ahead and a 10 minute gap.' } },
        { pain: 'Rescheduling takes several messages',
          text: `**The problem:** Moving one appointment can take several calls or emails.

**What Sevawell does:** It adds the visit to your calendar, and your calendar sends the patient an invitation. The invitation includes a private link to move or cancel the visit. When the patient uses it, your calendar updates and the old time becomes available again.

If two people choose the same time at the same moment, one booking is accepted and the other person is asked to choose another time.` },
        { pain: 'Booking forms can collect more information than needed',
          text: `**The problem:** Every health detail on a booking form is information you have to protect.

**What Sevawell does:** It asks only for a name and an email address. It does not ask for the reason for the visit. The name field does not accept links or phone numbers, which reduces spam.

Booking pages are hidden from search engines. Booking details are encrypted and removed from Sevawell about a week after the visit. The copy in your own calendar remains.` },
        { pain: 'Booking and notes are usually in separate tools',
          text: `**The problem:** After a visit, you have to open another tool, find the patient and start a note.

**What Sevawell does:** Today’s visits appear on the home page, and you can start the note for each visit in one click. Sevawell drafts the note from the recording for you to review. For details, see the Sevawell section in our guide to [AI note takers for clinicians](/blog/ai-note-taker-for-clinicians/#sevawell).` },
      ] },
      { kind: 'note', title: 'What Sevawell scheduling does not do yet', text: `
- It cannot be used with real patients. Use it for practice bookings only.
- It does not send text reminders. Patients only receive emails from your calendar.
- It does not take payments or deposits.
- It does not have a waitlist, intake forms, repeat visits or group bookings.
- It does not support teams. Each booking link is for one clinician.
- It requires Google Calendar or Outlook. A company called Zernio provides the connection.` },
    ],
    good: ['Patients book without an account', 'Available times come from your own calendar', 'Controls for notice, gaps and daily hours', 'Patients can move or cancel a visit from a link', 'Booking and notes are in the same app'],
    less: ['Not ready for real patients', 'No text reminders. Jane and NexHealth are better for reducing missed visits', 'No payments, waitlist or intake forms', 'Supports one clinician only'],
    prices: ['**Practice use:** free', '**Clinical use:** not available yet, and no price has been set'],
  }),
];

export default {
  slug: 'patient-scheduling-software',
  topic: 'scheduling',
  tag: '8 tools',
  date: '2027-01-04',
  title: '8 Best Patient Scheduling Software Tools in 2027',
  description: 'A comparison of eight patient scheduling tools, including Jane, SimplePractice, NexHealth and Acuity, with pricing, reminders, BAAs, pros and cons.',
  dek: 'A comparison of eight patient scheduling tools by price, reminders, HIPAA agreements and the type of practice each one suits.',
  cover: { alt: 'Line drawing of a month on a calendar with one day standing up as a booked visit, beside a laptop and a medical bag.', tint: 'green', figures: [['laptop', 208, 322, 400], ['medkit', 1000, 330, 380], ['calendar', 606, 312, 560]] },
  body: [
    `
Booking by phone takes staff time, and patients can only do it when someone is available to answer. Missed calls, late cancellations and forgotten appointments also leave gaps in the schedule.

Patient scheduling software lets patients book, move and cancel visits online. In a [Mayo Clinic study](https://medinform.jmir.org/2021/3/e23450) of online booking for children’s check-ups, 29.5% of self-scheduling activity took place outside office hours.

The lowest advertised price does not always include what a clinic needs. Reminders and HIPAA agreements are often on a higher plan. This guide compares eight tools and explains what each one is, who it is for, its pros and cons, and its pricing.`,
    { kind: 'note', title: 'How we made this list', text: 'Sevawell is our product, and it is number eight on this list. Its scheduling feature is new and **not ready for real patients yet**. We have not used the other seven tools with patients. Our reviews of them are based on their websites and pricing pages, read on January 2, 2027.' },
    `
## What is patient scheduling software?

Patient scheduling software is a tool that lets patients book appointments online and helps a practice manage its calendar. Basic tools show your available times. Larger systems also include reminders, intake forms, waitlists, payments and insurance checks.

Solo clinicians usually need booking, reminders and calendar sync. Practices with a front desk may also need waitlists and a connection to their records system.

## What to look for in patient scheduling software

- **Online booking without an account:** Extra steps make it harder for patients to finish a booking.
- **Reminders:** Check which plan includes them and whether text messages cost extra.
- **Business associate agreement (BAA):** In the US, practices covered by HIPAA usually need one. Check which plan includes it.
- **Approval:** Decide whether patients can book instantly or need to send a request first.
- **Booking rules:** Look for minimum notice, gaps between visits and different visit lengths.
- **Calendar sync:** Two-way sync helps prevent double bookings with your personal calendar.

## 8 best patient scheduling software tools in 2027

Here are the best patient scheduling software tools:`,
    { kind: 'quick', tools: null },
    'Each tool is reviewed in more detail below.',
    ...tools,
    '## Comparison of patient scheduling software',
    { kind: 'table', label: 'The eight scheduling tools compared', head: ['Tool', 'Best for', 'Lowest price', 'Reminders', 'Payments'], rows: [
      ['Jane', 'Allied health', '$59 a month', 'Email on all plans, texts from $79', 'Yes'],
      ['SimplePractice', 'Therapists', '$49 a month', 'From $79', 'Yes'],
      ['Carepatron', 'New practices', 'Free', 'From $31, billed yearly', 'Yes'],
      ['NexHealth', 'Dental and medical', 'Not published', 'Yes, with Communications', 'Yes, as a separate part'],
      ['Acuity', 'Simple solo practices', '$16 a month, billed yearly', 'Email on all plans, texts from $27', 'Yes'],
      ['Cal.com', 'Teams with a developer', 'Free', 'Email and text', 'Yes'],
      ['Calendly', 'Non-patient meetings', 'Free', 'On paid plans', 'On paid plans'],
      ['Sevawell', 'Practice use only', 'No price set', 'Calendar invitation only', 'No'],
    ] },
    `
## Does online booking increase no-shows?

The available evidence does not suggest that it does. In the same [Mayo Clinic study](https://medinform.jmir.org/2021/3/e23450), 3.07% of self-scheduled visits were no-shows, compared with 4.12% of visits scheduled by staff. The difference was not statistically significant.

The study covered children’s check-ups in one health system, so results may differ in your practice. Track your own no-show rate after you start.

## How to set up online booking

1. **Start with one visit type.** Follow-up visits are usually the simplest.
2. **Add a gap between visits.** Ten minutes is a reasonable starting point.
3. **Require at least one day of notice.** You can shorten it later.
4. **Test the booking page on a phone.** Book, move and cancel a visit yourself.
5. **Keep phone booking available.** Some patients cannot or prefer not to book online.

## Which patient scheduling software should you choose?

- **Jane** is the best choice for physiotherapy and other allied health clinics.
- **SimplePractice** is the best choice for therapists who want to approve new clients.
- **Carepatron** is the best free option for a new practice.
- **NexHealth** is a good choice for dental and medical practices with a front desk.
- **Acuity** suits simple practices that take payments when booking. Choose Premium if you need a BAA.
- **Cal.com** suits digital health teams with a developer.
- **Calendly** is suitable for meetings that do not involve patients.
- **Sevawell** is not available for clinical use yet. You can see its note-taking features in [the demo](/demo/).

## Frequently asked questions`,
    { kind: 'faq', items: [
      ['What is the best free patient scheduling software?', 'Carepatron is the best free option on this list. Its free plan includes online booking, video calls and payments for up to 100 appointments. Cal.com is also free for one person, but a BAA costs extra.'],
      ['Is Calendly HIPAA compliant?', 'We could not find a BAA offer on Calendly’s pricing or security pages on January 2, 2027. If HIPAA applies to you, do not use it for patient bookings without a signed agreement.'],
      ['Do I need a BAA for scheduling software?', 'In the US, practices covered by HIPAA usually do. A patient’s name together with a type of visit is health information. Confirm the requirement with your compliance adviser.'],
      ['How much does patient scheduling software cost?', 'For a solo practice, most plans with reminders on this list cost between $27 and $99 a month. Larger systems such as NexHealth provide a custom quote.'],
      ['Does Sevawell send text reminders?', 'No. Patients receive a calendar invitation by email with a private link to move or cancel the visit. Jane, Carepatron and NexHealth offer text reminders.'],
    ] },
  ].map((part) => (part.kind === 'quick' ? { ...part, tools } : part)),
};
