/**
 * Per-board view settings kept on this phone (localStorage), so a board opens the way you left it:
 * collapsed sections, filters and toggles. Every board view saves its settings here.
 */
export interface BoardPrefs {
  view: 'all' | 'mine' | 'unassigned';
  showDone: boolean;
  hideEmpty: boolean;
  collapsed: string[];
}

const DEFAULTS: BoardPrefs = { view: 'all', showDone: false, hideEmpty: false, collapsed: ['__done'] };

const key = (boardId: string) => `manila.board.${boardId}`;

export function loadBoardPrefs(boardId: string): BoardPrefs {
  try {
    const raw = localStorage.getItem(key(boardId));
    return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<BoardPrefs>) } : { ...DEFAULTS };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveBoardPrefs(boardId: string, prefs: BoardPrefs): void {
  try {
    localStorage.setItem(key(boardId), JSON.stringify(prefs));
  } catch {
    /* storage full or blocked: settings just won't stick */
  }
}
