import data from '../../../backend/knowledge_base/docs.json';
import type { HistoricalDoc } from '../types';

// Bundle the same course material used by FastAPI for offline practice.
export const FALLBACK_DOCS = data as HistoricalDoc[];
