// The repository interface. The game code never touches files or the network directly: it
// calls these methods. Phase 1 has `LocalTankRepository`; Phase 3 adds a remote one with the same methods.

/**
 * @typedef {import('../rules.js').TankState} TankState
 *
 * @typedef {object} TankRepository
 * @property {() => Promise<void>} load  reads the record, or starts a new tank
 * @property {() => TankState} getState
 * @property {() => ReturnType<typeof import('../rules.js').summarize>} getSummary  for the tray and the diagnostics
 * @property {() => void} markHintShown  the player has dropped a first flake
 * @property {(listener: (event: TankEvent) => void) => () => void} subscribe  fires once per change
 *
 * What changed, so a listener never has to guess or be told through side flags. A Phase 3 repository sends the
 * same events, possibly later than the call that caused them.
 * @typedef {{type: 'hint'} | {type: 'dev'}} TankEvent
 */

export {};
