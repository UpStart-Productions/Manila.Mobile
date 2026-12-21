import { Injectable, inject } from '@angular/core';
import Quill, { Delta } from 'quill';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { resolveAssetUrl } from '../../core/asset-url.util';

/** GET /mentions/candidates (same endpoint and shapes as the web editors). */
type Candidate =
  | { kind: 'user'; id: string; label: string; firstName: string; lastName: string | null; email: string; avatarUrl: string | null }
  | { kind: 'contact'; id: string; label: string; email: string | null; avatarUrl?: string | null }
  | { kind: 'task'; id: string; label: string; projectId: string; projectName: string }
  | { kind: 'project' | 'crmProject'; id: string; label: string; clientName: string | null }
  | { kind: 'invoice'; id: string; label: string; detail?: string };

/** One row in the @ list; also the data stored on the inserted mention (data-* attributes). */
export interface MentionItem {
  id: string;
  value: string;
  mentionType: string;
  email?: string;
  avatarUrl?: string;
  projectId?: string;
  projectName?: string;
  clientName?: string;
  detail?: string;
  [key: string]: string | undefined;
}

export interface MentionScope {
  projectId?: string | null;
  clientId?: string | null;
  /** property: a rental property's message thread (the admins and the crew who work there). */
  context?: 'property' | null;
}

/** Saved on the mention span, exactly as the web app's quill-mention config, so the server can notify @people. */
const DATA_ATTRIBUTES = ['id', 'value', 'denotationChar', 'mentionType', 'email', 'projectId', 'projectName', 'clientName'];

/**
 * @mentions for every rich-text editor in the app: people and contacts from the Manila API,
 * inserted in the same HTML format the web editors use (quill-mention), so mentioned people
 * get notified and the text renders the same on both.
 */
@Injectable({ providedIn: 'root' })
export class MentionService {
  private readonly api = inject(ApiService);

  /** Quill `modules.mention` options. `anchor` returns the element the list should sit just above. */
  module(scope: MentionScope, anchor: () => HTMLElement | null) {
    return {
      mentionDenotationChars: ['@'],
      allowedChars: /^[A-Za-z0-9\sÀ-ÿ.'#()\-]*$/,
      positioningStrategy: 'fixed' as const,
      mentionContainerClass: 'mention-suggest-container rte-mentions',
      mentionListClass: 'mention-suggest-list',
      listItemClass: 'mention-suggest-list-item',
      dataAttributes: DATA_ATTRIBUTES,
      showDenotationChar: true,
      spaceAfterInsert: true,
      source: (term: string, renderList: (items: MentionItem[], term: string) => void) => {
        void this.search(term, scope).then((items) => renderList(items, term));
      },
      renderItem: (item: MentionItem, term: string) => renderRow(item, term),
      // quill-mention binds these to the mention module, so `this` is the module (the list, the editor).
      onOpen: function (this: MentionModule) {
        placeAbove(anchor());
        wireMentionList(this);
      },
      onClose: function (this: MentionModule) {
        unwireMentionList(this);
      },
      // Every pick (phone tap, mouse click, Enter key) goes through pickMention, which swaps the typed
      // "@term" for the mention in ONE change. Never route picks back to quill-mention's insertItem.
      onSelect: function (this: MentionModule, data: Record<string, string | undefined>) {
        const item = this.values[this.itemIndex] ?? (data as MentionItem);
        pickMention(this, item, { at: this.mentionCharPos, end: this.cursorPos });
      },
    };
  }

  async search(term: string, scope: MentionScope): Promise<MentionItem[]> {
    try {
      const res = await firstValueFrom(
        this.api.get<{ candidates: Candidate[] }>('/mentions/candidates', {
          q: term.trim() || undefined,
          projectId: scope.projectId ?? undefined,
          clientId: scope.clientId ?? undefined,
          context: scope.context ?? undefined,
          limit: 20,
        }),
      );
      // Phone comments @ a person. Tasks and projects stay on the web list.
      return cluster(
        res.candidates.filter((c) => c.kind === 'user' || c.kind === 'contact'),
        term,
      ).map(toItem);
    } catch {
      return [];
    }
  }
}

/** People first, then tasks, then projects, each by how early the term matches (web order). */
function cluster(list: Candidate[], term: string): Candidate[] {
  const q = term.trim().toLowerCase();
  const rank = (c: Candidate) => {
    const i = c.label.toLowerCase().indexOf(q);
    return q ? (i === -1 ? 1000 : i) : 0;
  };
  const sort = (a: Candidate[]) => [...a].sort((x, y) => rank(x) - rank(y) || x.label.localeCompare(y.label));
  return [
    ...sort(list.filter((c) => c.kind === 'user' || c.kind === 'contact')),
    ...sort(list.filter((c) => c.kind === 'task')),
    ...sort(list.filter((c) => c.kind === 'project' || c.kind === 'crmProject')),
    ...sort(list.filter((c) => c.kind === 'invoice')),
  ];
}

function toItem(c: Candidate): MentionItem {
  switch (c.kind) {
    case 'user':
      return { id: c.id, value: c.label, mentionType: 'user', email: c.email, avatarUrl: c.avatarUrl ?? undefined };
    case 'contact':
      return { id: c.id, value: c.label, mentionType: 'contact', email: c.email ?? undefined, avatarUrl: c.avatarUrl ?? undefined };
    case 'task':
      return { id: c.id, value: c.label, mentionType: 'task', projectId: c.projectId, projectName: c.projectName };
    case 'invoice':
      return { id: c.id, value: c.label, mentionType: 'invoice', detail: c.detail };
    default:
      return { id: c.id, value: c.label, mentionType: c.kind, clientName: c.clientName ?? undefined };
  }
}

/** Asana-style row: avatar or icon, name with the typed part in bold, and a second line. */
function renderRow(item: MentionItem, term: string): HTMLElement {
  const row = document.createElement('div');
  row.className = 'manila-row';
  const lead = document.createElement('span');
  const isPerson = item.mentionType === 'user' || item.mentionType === 'contact';
  lead.className = isPerson ? 'manila-avatar' : 'manila-tile';
  const photo = isPerson ? resolveAssetUrl(item.avatarUrl ?? null, 'sm') : null;
  if (photo) {
    const img = document.createElement('img');
    img.src = photo;
    img.alt = '';
    lead.appendChild(img);
  } else if (isPerson) {
    lead.textContent = initialsOf(item.value);
  } else {
    lead.textContent = item.mentionType === 'task' ? '✓' : item.mentionType === 'invoice' ? '$' : '▤';
  }
  const text = document.createElement('span');
  text.className = 'manila-row__text';
  const title = document.createElement('span');
  title.className = 'manila-row__title';
  highlight(title, item.value, term);
  const sub = document.createElement('span');
  sub.className = 'manila-row__sub';
  sub.textContent = item.email || item.projectName || item.clientName || item.detail || labelFor(item.mentionType);
  text.append(title, sub);
  row.append(lead, text);
  return row;
}

function labelFor(type: string): string {
  return { user: 'Team member', contact: 'Contact', task: 'Task', project: 'Project', crmProject: 'Project', invoice: 'Invoice' }[type] ?? '';
}

function highlight(el: HTMLElement, text: string, term: string): void {
  const q = term.trim().toLowerCase();
  const i = q ? text.toLowerCase().indexOf(q) : -1;
  if (i < 0) {
    el.textContent = text;
    return;
  }
  el.append(text.slice(0, i));
  const b = document.createElement('strong');
  b.textContent = text.slice(i, i + q.length);
  el.append(b, text.slice(i + q.length));
}

function initialsOf(name: string): string {
  const w = name.trim().split(/\s+/).filter(Boolean);
  return ((w[0]?.[0] ?? '') + (w.length > 1 ? w[w.length - 1][0] : w[0]?.[1] ?? '')).toUpperCase() || '?';
}

/**
 * Put the list as a full-width card just above `anchor` (the composer or the keyboard toolbar),
 * like Asana, instead of at the caret. CSS (.rte-mentions in global.scss) reads these variables.
 */
export function placeAbove(anchor: HTMLElement | null): void {
  const root = document.documentElement;
  const vv = window.visualViewport;
  const viewportBottom = vv ? vv.height + vv.offsetTop : window.innerHeight;
  const top = anchor ? anchor.getBoundingClientRect().top : viewportBottom;
  root.style.setProperty('--rte-mention-bottom', `${Math.max(0, window.innerHeight - top + 8)}px`);
  root.style.setProperty('--rte-mention-max', `${Math.max(140, top - 110)}px`);
}

/** The parts of quill-mention's module the list fixes below use. */
interface MentionModule {
  mentionContainer: HTMLElement;
  quill: Quill;
  itemIndex: number;
  values: MentionItem[];
  mentionCharPos?: number;
  cursorPos?: number;
  hideMentionList(): void;
  __manilaOutside?: (e: Event) => void;
  __manilaTapWired?: boolean;
  __manilaHide?: () => void;
}

/** Where the typed "@term" was when the pick started: `at` is the @, `end` the caret just after the term. */
export interface MentionSpot {
  at?: number;
  end?: number;
}

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 *  PHONE @MENTION PICKING. READ BEFORE CHANGING ANYTHING BELOW.
 *
 *  This has broken on phones and been rewritten several times (Dec 1 f315ab2, Dec 18 96e8e06,
 *  Dec 18 45c02eb). Each rewrite dropped part of the one before, and the bug came back:
 *  tap a name, the "@" disappears, and no name is added.
 *
 *  The rules, each covered by mention.service.spec.ts (npm run test:mentions, which runs before
 *  every build):
 *   1. A finger on the list never takes focus from the editor (pointerdown preventDefault for
 *      touch/pen). Focus loss closes the list and drops the caret mid-pick.
 *   2. The pick happens on touchend from the list's own data (m.values), not from quill-mention's
 *      mouseup, which a phone tap may never send. The mouse events a tap may send afterwards are
 *      swallowed so the name is not inserted twice.
 *   3. The "@term" is swapped for the mention in ONE Quill change (pickMention / swapInMention).
 *      quill-mention's insertItem deletes first and inserts second; anything that interrupts in
 *      between leaves the "@" deleted and no name. Do not call insertItem.
 *   4. If the keyboard is still composing the word (iOS predictive text), let it finish first,
 *      then swap, so the keyboard can't write its word back over the mention.
 *
 *  Change this only with the spec passing, and test a tap on a real phone. Keep mention changes
 *  in their own commit so they are easy to spot in history.
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 */
function wireMentionList(m: MentionModule): void {
  if (!m.__manilaTapWired) {
    m.__manilaTapWired = true;
    const box = m.mentionContainer;
    let startY = 0;
    let moved = false;
    let holding = false;
    let pickedAt = 0;
    let spot: MentionSpot = {};

    // While a finger is on the list, quill-mention may not close it (it does so when the caret goes).
    const hide = m.hideMentionList.bind(m);
    m.__manilaHide = hide;
    m.hideMentionList = () => {
      if (holding) return;
      hide();
    };

    // Rule 1: keep focus (and the keyboard) in the editor. Mouse is left alone: quill-mention picks on mouseup.
    box.addEventListener(
      'pointerdown',
      (e) => {
        if (e.pointerType !== 'mouse') e.preventDefault();
      },
      { passive: false },
    );
    box.addEventListener(
      'touchstart',
      (e) => {
        holding = true;
        moved = false;
        startY = e.touches[0]?.clientY ?? 0;
        spot = { at: m.mentionCharPos, end: m.cursorPos };
      },
      { passive: true },
    );
    box.addEventListener(
      'touchmove',
      (e) => {
        if (Math.abs((e.touches[0]?.clientY ?? 0) - startY) > 8) moved = true;
      },
      { passive: true },
    );
    box.addEventListener('touchcancel', () => {
      holding = false;
    });
    // Rule 2: pick on touchend.
    box.addEventListener(
      'touchend',
      (e) => {
        holding = false;
        if (moved) return;
        const row = (e.target as HTMLElement | null)?.closest('li[data-index]') as HTMLElement | null;
        if (!row || row.dataset['disabled'] === 'true') return;
        e.preventDefault();
        e.stopPropagation();
        const index = Number(row.dataset['index']);
        const item = m.values[index];
        if (!item) return;
        pickedAt = Date.now();
        m.itemIndex = index;
        pickMention(m, item, {
          at: spot.at ?? m.mentionCharPos,
          end: spot.end ?? m.cursorPos,
        });
      },
      { passive: false },
    );
    // A tap that also sends mouse events must not pick a second time.
    for (const type of ['mousedown', 'mouseup', 'click']) {
      box.addEventListener(
        type,
        (e) => {
          if (Date.now() - pickedAt > 700) return;
          e.preventDefault();
          e.stopImmediatePropagation();
        },
        true,
      );
    }
  }
  if (!m.__manilaOutside) {
    m.__manilaOutside = (e: Event) => {
      const target = e.target as Node | null;
      if (!target || m.mentionContainer.contains(target) || m.quill.root.contains(target)) return;
      (m.__manilaHide ?? m.hideMentionList).call(m);
    };
    document.addEventListener('pointerdown', m.__manilaOutside, true);
  }
}

function unwireMentionList(m: MentionModule): void {
  if (m.__manilaOutside) document.removeEventListener('pointerdown', m.__manilaOutside, true);
  m.__manilaOutside = undefined;
}

/** Close the list, then swap the typed "@term" for the mention (after any keyboard composition ends). Rules 3 and 4. */
function pickMention(m: MentionModule, item: MentionItem, spot: MentionSpot): void {
  const quill = m.quill;
  const data = mentionData(item);
  (m.__manilaHide ?? m.hideMentionList).call(m);

  const composition = (quill as unknown as { composition?: { isComposing?: boolean } }).composition;
  if (!composition?.isComposing) {
    swapInMention(quill, data, spot);
    return;
  }
  // iOS is still writing the word: blurring makes it commit; swap once it has.
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    quill.root.removeEventListener('compositionend', afterCompose);
    swapInMention(quill, data, spot);
  };
  const afterCompose = () => setTimeout(go, 0);
  quill.root.addEventListener('compositionend', afterCompose);
  quill.root.blur();
  setTimeout(go, 200);
}

/** Data saved on the mention span: the web's data attributes only, as strings, with the @ (same HTML as the web). */
function mentionData(item: MentionItem): Record<string, string> {
  const data: Record<string, string> = {};
  for (const key of DATA_ATTRIBUTES) {
    const value = item[key];
    if (typeof value === 'string') data[key] = value;
  }
  data['denotationChar'] = '@';
  return data;
}

const TERM_CHAR = /[A-Za-z0-9À-ÿ.'#()\-]/;

/**
 * Replace "@term" with the mention and a space in a single change, and put the caret after them.
 * Finds the @ again if the text moved since the list opened. Returns false (and changes nothing) if no @ is found.
 */
export function swapInMention(quill: Quill, data: Record<string, string>, spot: MentionSpot): boolean {
  const length = quill.getLength();
  const charAt = (i: number): string => {
    if (i < 0 || i >= length) return '';
    const op = quill.getContents(i, 1).ops[0];
    return typeof op?.insert === 'string' ? op.insert : '';
  };

  let at = spot.at ?? -1;
  if (charAt(at) !== '@') {
    // The @ moved (text changed under the list): take the nearest @ before where the caret was.
    const from = Math.min(spot.end ?? length - 1, length - 1);
    at = -1;
    for (let i = from; i >= 0 && i >= from - 40; i--) {
      if (charAt(i) === '@') {
        at = i;
        break;
      }
    }
    if (at < 0) return false;
  }

  // The term runs to where the caret was, plus any letters the keyboard added when it finished the word.
  let end = Math.max(at + 1, Math.min(spot.end ?? at + 1, length - 1));
  if (spot.at !== at) end = at + 1;
  while (end < length - 1 && end - at <= 40 && TERM_CHAR.test(charAt(end))) end++;

  quill.updateContents(new Delta().retain(at).delete(end - at).insert({ mention: data }).insert(' '), 'user');
  quill.setSelection(at + 2, 0, 'user');
  return true;
}
