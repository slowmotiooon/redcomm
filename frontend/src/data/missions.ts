import data from '../../../backend/knowledge_base/missions.json';
import type { MissionConfig } from '../types';

// Bundle the same course material used by FastAPI for offline practice.
export const FALLBACK_MISSIONS = data as MissionConfig[];
