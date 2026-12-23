import type { PhysicsService } from './physics';
import type { SignalService, WorldService } from './world';
import type { CityService } from './city';
import type { VehicleService } from './vehicles';
import type { CharacterService, NpcService, PlayerService } from './characters';
import type {
  CombatService, EconomyService, HeatService, InteractService, MapService, MissionService, PopulationService,
  ProgressService, SaveService, SettingsService,
} from './gameplay';
import type {
  AudioService, CameraService, FxService, InputService, PagerService, RadioService, RenderService, TimeService,
  UiService, WaterService, WeatherService,
} from './presentation';

/** Every shared service. Get one with ctx.get('name'). */
export interface Services {
  physics: PhysicsService;
  render: RenderService;
  world: WorldService;
  signals: SignalService;
  city: CityService;
  time: TimeService;
  weather: WeatherService;
  water: WaterService;
  vehicles: VehicleService;
  characters: CharacterService;
  player: PlayerService;
  npcs: NpcService;
  population: PopulationService;
  combat: CombatService;
  heat: HeatService;
  economy: EconomyService;
  progress: ProgressService;
  save: SaveService;
  settings: SettingsService;
  interact: InteractService;
  map: MapService;
  missions: MissionService;
  camera: CameraService;
  input: InputService;
  audio: AudioService;
  radio: RadioService;
  fx: FxService;
  ui: UiService;
  pager: PagerService;
}
export type ServiceKey = keyof Services;
