import controls from '../data/controls.json' with { type: 'json' };
import crosswalk from '../data/crosswalk.json' with { type: 'json' };
import packets from '../data/vendor_packets.json' with { type: 'json' };
import questions from '../data/questions.json' with { type: 'json' };
import type { Packet, Question } from './types.ts';

export const QUESTIONS = questions as Question[];
export const PACKETS = packets as unknown as Packet[];
export const CROSSWALK = crosswalk;
export const CONTROLS = controls.controls as { label: string; oscal_id: string; title: string }[];
export const CONTROL_TITLE = new Map(CONTROLS.map((c) => [c.label, c.title]));
export const SEED = 20261207;
export const FEATURED_PACKET = 'VP-01';
