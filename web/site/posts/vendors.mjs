/** What every post says about a company in the same way: its name, its logo and a picture of its site. */
const CHECKED = 'January 2, 2027';
const SITES = {
  heidi: ['Heidi', 'heidihealth.com'], freed: ['Freed', 'getfreed.ai'], nabla: ['Nabla', 'nabla.com'], suki: ['Suki', 'suki.ai'], twofold: ['Twofold', 'trytwofold.com'],
  abridge: ['Abridge', 'abridge.com'], upheal: ['Upheal', 'upheal.io'], mentalyc: ['Mentalyc', 'mentalyc.com'], blueprint: ['Blueprint', 'blueprint.ai'],
  simplepractice: ['SimplePractice', 'simplepractice.com'], carepatron: ['Carepatron', 'carepatron.com', 'svg'], jane: ['Jane', 'jane.app'],
  acuity: ['Acuity Scheduling', 'acuityscheduling.com'], calcom: ['Cal.com', 'cal.com/hipaa'], nexhealth: ['NexHealth', 'nexhealth.com'], calendly: ['Calendly', 'calendly.com'],
};

export const vendor = (id, rest) => {
  const [name, url, kind = 'webp'] = SITES[id];
  return {
    kind: 'tool', id, name, logo: `${id}.${kind}`, ...rest,
    shot: { src: `/blog-pics/tools/${id}.webp`, width: 1440, height: 900, url, alt: `The top of ${name}’s website.`, caption: `${name}’s website on ${CHECKED}.` },
  };
};

export const sevawell = (rest) => ({ kind: 'tool', id: 'sevawell', name: 'Sevawell', logo: 'sevawell.svg', ...rest });
