import type { InputContext } from '../../contracts';
import type { Actions } from './state';

export type Device = 'keyboard' | 'gamepad' | 'touch';

/** What every input device needs from the input system. */
export interface DeviceHooks {
  actions: Actions;
  context(): InputContext;
  /** The player just used this device: prompts follow it. */
  used(device: Device): void;
}
