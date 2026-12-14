import type { Bookmark, LiveState } from '../shared/schema.js';

export function mountScene(): void;

export interface Snapshot {
  season: Bookmark['season'];
  zone: 'bay' | 'village' | 'forest' | 'alpine';
  camera: Omit<Bookmark['camera'], 'to'>;
  isNight: boolean;
  wind: number;
  rain: number;
  temperature: number;
  fog: number;
  villageTier: number;
  prosperity: number;
  unlockedIds: string[];
  unlockedCount: number;
  totalWonders: number;
  cinemaMode: boolean;
}
declare global {
  interface Window {
    WeatherValleyAPI: {
      getSnapshot(): Snapshot;
      ensurePlaying(): void;
      showNarration(message: string): void;
      restoreBookmark(bookmark: Bookmark): void;
      importUnlockedWonders(ids: string[]): void;
      dispose(): void;
      onWonderUnlocked: (() => void) | null;
    };
    WeatherValley: {
      director: {
        applyDirectorPayload(payload: LiveState): boolean;
        getLastSeq(): number;
      };
      traeBridge: {
        quickSaveCurrentBookmark(): void;
        toggleExpandMode(): void;
      };
    };
  }
}
