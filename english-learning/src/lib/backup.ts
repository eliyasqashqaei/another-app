import type { AppState } from '../types';
import { defaultState } from './store';

export function downloadBackup(state: AppState): void {
  const data = { app: 'english-learning', version: 1, exportedAt: new Date().toISOString(), state };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `english-learning-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function parseBackup(text: string): AppState {
  const parsed = JSON.parse(text) as unknown;
  const obj = parsed as { state?: AppState } & Partial<AppState>;
  const candidate = (obj && typeof obj === 'object' && 'state' in obj ? obj.state : obj) as AppState | undefined;
  if (!candidate || typeof candidate !== 'object' || typeof candidate.xp !== 'number') {
    throw new Error('ساختار فایل پشتیبان معتبر نیست.');
  }
  return { ...defaultState(), ...candidate, settings: { ...defaultState().settings, ...(candidate.settings ?? {}) } };
}

export function readBackupFile(file: File): Promise<AppState> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        resolve(parseBackup(String(reader.result)));
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error('خواندن فایل ناموفق بود.'));
    reader.readAsText(file);
  });
}
