import { missions } from '../../contracts';
import './cast';
import { m01 } from './m01_entrega';
import { m02 } from './m02_ferro';
import { m03 } from './m03_antenas';
import { m04 } from './m04_balde';
import { m05 } from './m05_racha';

missions.add(m01, m02, m03, m04, m05);
