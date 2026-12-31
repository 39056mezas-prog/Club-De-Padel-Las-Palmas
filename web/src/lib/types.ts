/* Row shapes match the Supabase tables (supabase/migrations/*_club_booking.sql). */
export type CourtSurface = 'glass' | 'clay';
export interface ClubCourtRow { id: string; club_id: string; number: number; name: string | null; surface: CourtSurface; singles: boolean; active: boolean }
export interface ClubHoursRow { club_id: string; weekday: number; opens: string; closes: string }
export type BookingStatus = 'held' | 'confirmed' | 'played' | 'cancelled' | 'expired';
export interface BookingRow {
  id: string; club_court_id: string; during_start: string; during_end: string;
  status: BookingStatus; source: 'web' | 'walk_in' | 'staff';
  contact_name: string | null; contact_phone?: string | null;
  hold_expires_at?: string; created_at: string; code?: string;
  /** Paid with a card, in MXN. */
  paid_mxn?: number;
}
export interface TakenRange { club_court_id: string; during: [string, string]; status: BookingStatus }
export interface HoldRequest { courtId: string; startISO: string; endISO: string; name: string; phone: string; idempotencyKey?: string }
export interface Tournament { id: string; slug: string; name: string; description: string; status: string; starts_at: string; venue: string; matches_played?: number; matches_total?: number }
/** Engine `Standing` shape — src/engine/rankings.ts */
export interface Standing {
  position: number; competitor: string; competitorName: string;
  played: number; wins: number; draws: number; losses: number;
  pointsFor: number; pointsAgainst: number; pointDiff: number;
  setsWon: number; setsLost: number; rankingPoints: number; tied?: boolean;
}
export interface Match { id: string; tournament_id: string; round_id: string; court_id: string; status: string; scheduled_at: string; sideA: string; sideB: string; score: { a: number; b: number } | null }
export interface Round { id: string; tournament_id: string; number: number; status: string; starts_at: string; label: string }
export interface Team { id: string; tournament_id: string; name: string; abbr: string; seed: number; group_label: string; status: string }
export class SlotTakenError extends Error { constructor() { super('taken'); this.name = 'SlotTakenError'; } }
