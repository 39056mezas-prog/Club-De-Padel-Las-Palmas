import { create } from 'zustand';
import type { Assigned } from '../lib/api';
import type { Slot } from '../lib/slots';
import type { BookingRow } from '../lib/types';
import type { Court } from '../content/courts';

const ls = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};

export type StopId = 'sky' | 'gate' | 'overview' | 'map' | `court-${number}` | 'bolea';
export type Tier = 'desktop' | 'mobile' | 'poster';

interface Contact { name: string; phone: string }
export interface Confirmed { booking: BookingRow; court: Court; slot: Slot }

interface State {
  /* world */
  stop: StopId;
  tier: Tier;
  worldReady: boolean;
  setStop: (s: StopId) => void;
  setTier: (t: Tier) => void;
  setWorldReady: (b: boolean) => void;

  /* the 3D club, driven by the booking */
  freeCourts: number[] | null;    // null = no booking context, all courts neutral
  selectedCourt: number | null;
  hoverCourt: number | null;
  showLabels: boolean;
  pick: { n: number; at: number } | null; // a court clicked in 3D
  setCourtView: (v: Partial<Pick<State, 'freeCourts' | 'selectedCourt' | 'showLabels'>>) => void;
  setHoverCourt: (n: number | null) => void;
  requestPick: (n: number) => void;

  /* visitor */
  visited: boolean;
  markVisited: () => void;
  contact: Contact;
  setContact: (c: Contact) => void;

  /* booking */
  assigned: Assigned | null;
  courtIdx: number;        // index into assigned.free
  setAssigned: (a: Assigned | null) => void;
  setCourtIdx: (i: number) => void;
  confirmed: Confirmed | null;
  setConfirmed: (c: Confirmed | null) => void;
}

export const useStore = create<State>((set) => ({
  stop: 'sky',
  tier: 'desktop',
  worldReady: false,
  setStop: (stop) => set({ stop }),
  setTier: (tier) => set({ tier }),
  setWorldReady: (worldReady) => set({ worldReady }),

  freeCourts: null,
  selectedCourt: null,
  hoverCourt: null,
  showLabels: false,
  pick: null,
  setCourtView: (v) => set(v),
  setHoverCourt: (hoverCourt) => set({ hoverCourt }),
  requestPick: (n) => set({ pick: { n, at: Date.now() } }),

  visited: ls.get('lp.visited', false),
  markVisited: () => { ls.set('lp.visited', true); set({ visited: true }); },
  contact: ls.get<Contact>('lp.contact', { name: '', phone: '' }),
  setContact: (contact) => { ls.set('lp.contact', contact); set({ contact }); },

  assigned: null,
  courtIdx: 0,
  setAssigned: (assigned) => set({ assigned, courtIdx: 0 }),
  setCourtIdx: (courtIdx) => set({ courtIdx }),
  confirmed: null,
  setConfirmed: (confirmed) => set({ confirmed }),
}));
