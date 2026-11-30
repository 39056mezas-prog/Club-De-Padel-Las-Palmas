export * from './types.ts';
export * from './rng.ts';
export * from './history.ts';
export * from './scoring.ts';
export * from './rankings.ts';
export * from './substitutions.ts';
export * from './knockout.ts';
export * from './formats/americano.ts';
export * from './formats/mexicano.ts';
export * from './formats/roundrobin.ts';
export * from './formats/fixedTeam.ts';
/** Stored with every round and standings snapshot so results can be reproduced and explained later. */
export const ENGINE_VERSION = '0.2.0';
