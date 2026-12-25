import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mpRoot = path.resolve(__dirname, '..');
const kbDir = path.resolve(mpRoot, '../backend/knowledge_base');
const dataDir = path.resolve(mpRoot, 'data');

fs.mkdirSync(dataDir, { recursive: true });

const missions = JSON.parse(fs.readFileSync(path.join(kbDir, 'missions.json'), 'utf-8'));
missions.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

const docs = JSON.parse(fs.readFileSync(path.join(kbDir, 'docs.json'), 'utf-8'));

const missionsTs = `// Auto-generated from backend/knowledge_base/missions.json via \`pnpm run sync-kb\`
import type { MissionConfig } from '../types/index';

export const FALLBACK_MISSIONS: MissionConfig[] = ${JSON.stringify(missions, null, 2)};
`;

const docsTs = `// Auto-generated from backend/knowledge_base/docs.json via \`pnpm run sync-kb\`
import type { HistoricalDoc } from '../types/index';

export const FALLBACK_DOCS: HistoricalDoc[] = ${JSON.stringify(docs, null, 2)};
`;

fs.writeFileSync(path.join(dataDir, 'missions.ts'), missionsTs, 'utf-8');
fs.writeFileSync(path.join(dataDir, 'docsFallback.ts'), docsTs, 'utf-8');

console.log(`Synced ${missions.length} missions and ${docs.length} docs into miniprogram/data/`);
