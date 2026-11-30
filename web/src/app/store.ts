import { create } from 'zustand';
import type { Assigned } from '../lib/api';
import type { Slot } from '../lib/slots';
import type { BookingRow } from '../lib/types';
import type { Court } from '../content/courts';

const ls = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};

export type StopId = 'sky' | 'gate' | 'overview' | `court-${number}` | 'bolea';
export type Tier = 'desktop' | 'mobile' | 'poster';

interface Contact { name: string; phone: string }
export interface Confirmed { booking: BookingRow; court: Court; slot: Slot }

interface State {
  /* world */
  stop: StopId;
  tier: Tier;
  splatProgress: number;   // 0..1
  splatReady: boolean;
  splatFailed: boolean;
  setStop: (s: StopId) => void;
  setTier: (t: Tier) => void;
  setSplat: (p: Partial<Pick<State, 'splatProgress' | 'splatReady' | 'splatFailed'>>) => void;

  /* visitor */
  visited: boolean;
  markVisited: () => void;
  walkedIn: boolean;           // came to the court through the walk-in (Back plays it reversed)
  setWalkedIn: (b: boolean) => void;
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
  splatProgress: 0,
  splatReady: false,
  splatFailed: false,
  setStop: (stop) => set({ stop }),
  setTier: (tier) => set({ tier }),
  setSplat: (p) => set(p),

  visited: ls.get('lp.visited', false),
  markVisited: () => { ls.set('lp.visited', true); set({ visited: true }); },
  walkedIn: false,
  setWalkedIn: (walkedIn) => set({ walkedIn }),
  contact: ls.get<Contact>('lp.contact', { name: '', phone: '' }),
  setContact: (contact) => { ls.set('lp.contact', contact); set({ contact }); },

  assigned: null,
  courtIdx: 0,
  setAssigned: (assigned) => set({ assigned, courtIdx: 0 }),
  setCourtIdx: (courtIdx) => set({ courtIdx }),
  confirmed: null,
  setConfirmed: (confirmed) => set({ confirmed }),
}));
