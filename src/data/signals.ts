/**
 * The International Code of Signals, as flown on this site. Wording is verbatim from Pub. 102 (1969, revised 2020), page 22.
 * `lines` breaks each meaning where it sits on its flag; joined with spaces it is the official sentence.
 */
import { STUDIO } from './vessels';

export interface Signal {
  readonly letter: string;
  readonly lines: readonly string[];
  readonly link?: { readonly href: string; readonly label: string; readonly turn?: boolean };
}

export const HOIST: readonly Signal[] = [
  { letter: 'B', lines: ['I am taking in,', 'or discharging,', 'or carrying', 'dangerous', 'goods.'] },
  { letter: 'U', lines: ['You are', 'running', 'into', 'danger.'] },
  { letter: 'L', lines: ['You should', 'stop your', 'vessel', 'instantly.'] },
  { letter: 'K', lines: ['I wish to', 'communicate', 'with you.'], link: { href: `mailto:${STUDIO.supportEmail}`, label: 'Say hello' } },
  { letter: 'H', lines: ['I have a', 'pilot on', 'board.'], link: { href: '/agent-os', label: 'For your agent', turn: true } },
  { letter: 'E', lines: ['I am altering', 'my course', 'to starboard.'] },
  { letter: 'A', lines: ['I have a', 'diver down;', 'keep well', 'clear at', 'slow speed.'] },
  { letter: 'D', lines: ['Keep clear of me;', 'I am maneuvering', 'with difficulty.'] },
];

/** One flag for each plain page. */
export const PAGE_SIGNALS = {
  Q: 'My vessel is “healthy” and I request free pratique.',
  U: 'You are running into danger.',
  V: 'I require assistance.',
} as const;
