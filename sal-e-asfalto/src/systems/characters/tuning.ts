/** The numbers behind how people move and get hurt. Metres, seconds, radians. */
export const RADIUS = 0.3;
/** Gap the character controller keeps to surfaces. Feet rest this far above the ground. */
export const SKIN = 0.02;
/** The capsule floats this far above the feet: grazing a very large floor, the controller reports ghost walls. */
export const CLEARANCE = 0.05;
export const CROUCH_HEIGHT = 1.15;

export const SPEED = { walk: 1.5, jog: 3.6, sprint: 6.4, crouch: 1.5, aim: 2.4, swim: 1.3, swimFast: 2.6 } as const;
export const ACCEL = 14;
export const BRAKE = 18;
export const AIR_ACCEL = 4;
/** Downward speed held while standing, so the controller keeps touching the floor. */
export const STICK = 0.5;

/** A lighter rise and a quicker fall read better than real gravity. */
export const GRAVITY_UP = 16;
export const GRAVITY_DOWN = 22;
export const TERMINAL = 45;
const JUMP_HEIGHT = 1.1;
export const JUMP_SPEED = Math.sqrt(2 * GRAVITY_UP * JUMP_HEIGHT);
export const COYOTE = 0.12;
export const JUMP_BUFFER = 0.14;

export const STEP_MAX = 0.35;
export const MAX_SLOPE = (50 * Math.PI) / 180;
export const VAULT_MAX = 1.1;
export const LEDGE_MAX = 2.4;

export const SPRINT_SECONDS = 12;
export const REFILL_SECONDS = 7;

export const FALL_SAFE = 4.5;
export const FALL_DAMAGE = 12;
export const FALL_RAGDOLL = 6.5;

/** Closing speed above which a vehicle knocks a person down instead of pushing. */
export const KNOCK_SPEED = 4;
/** Leaving a vehicle faster than this is a jump and a tumble. */
export const BAIL_SPEED = 6;
export const BOARD_SECONDS = 0.9;
export const ALIGHT_SECONDS = 0.55;
/** Seated people have their feet this far under the seat's hip point. */
export const SEAT_DROP = 0.5;

/** Feet deeper than this under the surface means swimming; standing needs less than the second. */
export const SWIM_IN = 1.15;
export const SWIM_OUT = 1.0;
/** Feet below the surface while floating: head and shoulders stay out. */
export const FLOAT_DEPTH = 1.3;

/** Beyond this from the player people follow the ground without the physics controller. */
export const FAR_IN = 45;
export const FAR_OUT = 40;

export const REGEN_CAP = 50;
export const REGEN_PER_SECOND = 2.5;
export const REGEN_DELAY = 6;
