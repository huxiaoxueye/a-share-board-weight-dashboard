import fs from 'node:fs/promises';
import path from 'node:path';
import { CONFIG } from './config.js';

const snapshotFile = path.join(CONFIG.dataDir, 'snapshot.json');
const historyDir = path.join(CONFIG.dataDir, 'history');

export async function saveSnapshot(snapshot) {
  await fs.mkdir(CONFIG.dataDir, { recursive: true });
  await fs.writeFile(snapshotFile, JSON.stringify(snapshot), 'utf8');
}

export async function loadSnapshot() {
  try {
    return JSON.parse(await fs.readFile(snapshotFile, 'utf8'));
  } catch {
    return null;
  }
}

export async function archiveSnapshot(snapshot) {
  await fs.mkdir(historyDir, { recursive: true });
  await fs.writeFile(path.join(historyDir, `${snapshot.tradeDate}.json`), JSON.stringify(snapshot), 'utf8');
}
