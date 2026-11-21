import { STORY, type StoryState } from '../data/story';

const KEY = 'crucible-garden.story.v1';

interface StoryData {
  runs: number;
  deaths: number;
  wins: number;
  duos: number;
  seen: string[];
}

/** 劇情進度：冒險次數、倒下次數、勝利次數、看過的對話 */
class StoryStoreImpl {
  data: StoryData = { runs: 0, deaths: 0, wins: 0, duos: 0, seen: [] };

  constructor() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) this.data = { ...this.data, ...(JSON.parse(raw) as Partial<StoryData>) };
    } catch {
      /* ignore */
    }
  }

  private save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      /* ignore */
    }
  }

  recordRun(victory: boolean, duos: number): void {
    this.data.runs++;
    if (victory) this.data.wins++;
    else this.data.deaths++;
    this.data.duos = Math.max(this.data.duos, duos);
    this.save();
  }

  /** 下一段還沒看過、條件符合的劇情 */
  next(state: Omit<StoryState, 'runs' | 'deaths' | 'wins' | 'duos'>) {
    const s: StoryState = { ...state, runs: this.data.runs, deaths: this.data.deaths, wins: this.data.wins, duos: this.data.duos };
    return STORY.find((sc) => !this.data.seen.includes(sc.id) && sc.when(s));
  }

  markSeen(id: string): void {
    if (!this.data.seen.includes(id)) this.data.seen.push(id);
    this.save();
  }
}

export const StoryStore = new StoryStoreImpl();
