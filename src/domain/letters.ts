import { shelter } from '../shelter.config';

/** Kind drafts for a no. Staff reads and changes them before anything goes out. */

export const NO_REASONS = [
  { value: 'other-home', label: 'Another home fit better' },
  { value: 'children', label: 'Not safe with the children there' },
  { value: 'animals', label: 'Not a fit with the animals there' },
  { value: 'time', label: 'Too many hours alone' },
  { value: 'space', label: 'Yard, fence, or landlord' },
  { value: 'other', label: 'Something else' }
] as const;

export function kindNo(reason: string, person: string, animal: string, signer: string): string {
  const first = person.trim().split(/\s+/)[0] || 'there';
  const middle: Record<string, string> = {
    'other-home': `${animal} is going home with somebody else. There were a few good applications, and yours was 1 of them. We could only pick 1, and it came down to small things, not to anything you did wrong.`,
    children: `We don’t think ${animal} is right for a home with children your kids' age. It isn’t about them. ${animal} gets scared in a way we can’t promise around, and we’d rather be careful now than sorry in June.`,
    animals: `We don’t think ${animal} would get along with the animals you already have. They were there first, and they get a vote.`,
    time: `${animal} can’t be alone for as long as your workday is. Lots of our animals can, and do, and sleep right through it.`,
    space: `${animal} needs a different setup than you have right now, with the yard, the fence, or the lease. Those things can change, and if they do, tell us.`,
    other: `We don’t think ${animal} is the right match for your home. That is a call about 1 animal and 1 house, not about you.`
  };
  return `Hi ${first},

Thank you for asking about ${animal}, and for all the care you put into your answers.

This is a no, and I wanted to say it plainly and soon.

${middle[reason] ?? middle.other}

If you’d like, call me at ${shelter.contact.phone} and tell me about your days. I may know somebody here who would be glad to have them.

${signer}
${shelter.name}`;
}

export function yesLetter(person: string, animal: string, signer: string): string {
  const first = person.trim().split(/\s+/)[0] || 'there';
  return `Hi ${first},

It’s a yes. We’d like ${animal} to go home with you.

Bring a photo ID, the fee, and a way to get ${animal} home safely. We need about 45 minutes, and most of that is us telling you things you already know.

Questions before then? Call ${shelter.contact.phone}.

${signer}
${shelter.name}`;
}
