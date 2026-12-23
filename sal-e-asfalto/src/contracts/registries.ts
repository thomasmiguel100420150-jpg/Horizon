import { Registry } from '../core/registry';
import type { DistrictStyle, Landmark, PropDef } from './city';
import type { Archetype, CharacterAppearance, CharacterVisual } from './characters';
import type { GameContext } from './core';
import type { AchievementDef, MissionDef, WeaponSpec } from './gameplay';
import type { RadioStationDef, SfxDef } from './presentation';
import type { VehicleModel, VehicleSimFactory, VehicleSpec } from './vehicles';

/** Content is added at import time: `vehicleSpecs.add({...})`. Read it in init or later. */
export const vehicleSpecs = new Registry<VehicleSpec>('vehicle');
export const vehicleModels = new Registry<VehicleModel>('vehicle-model');
export const vehicleSims = new Registry<VehicleSimFactory>('vehicle-sim');
export const weaponSpecs = new Registry<WeaponSpec>('weapon');
export const archetypes = new Registry<Archetype>('archetype');
export const props = new Registry<PropDef>('prop');
export const landmarks = new Registry<Landmark>('landmark');
export const districtStyles = new Registry<DistrictStyle & { id: string }>('district-style');
export const missions = new Registry<MissionDef>('mission');
export const achievements = new Registry<AchievementDef>('achievement');
export const sfx = new Registry<SfxDef>('sfx');
export const radioStations = new Registry<RadioStationDef>('radio-station');

/** Builders one module offers to another. Set at import time, read in init or later; may be missing. */
export const factories: {
  /** Body, clothes and animation of one person. */
  humanoid?: (ctx: GameContext, appearance: CharacterAppearance) => CharacterVisual;
} = {};
