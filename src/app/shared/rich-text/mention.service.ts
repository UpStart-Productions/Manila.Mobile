import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { resolveAssetUrl } from '../../core/asset-url.util';

/** GET /mentions/candidates (same endpoint and shapes as the web editors). */
type Candidate =
  | { kind: 'user'; id: string; label: string; firstName: string; lastName: string | null; email: string; avatarUrl: string | null }
  | { kind: 'contact'; id: string; label: string; email: string | null }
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
      return { id: c.id, value: c.label, mentionType: 'contact', email: c.email ?? undefined };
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
  quill: { root: HTMLElement; focus(): void };
  itemIndex: number;
  values: MentionItem[];
  selectItem(): void;
  insertItem(data: MentionItem & { denotationChar: string }, programmaticInsert?: boolean): void;
  hideMentionList(): void;
  __manilaOutside?: (e: Event) => void;
  __manilaTapWired?: boolean;
  __manilaHide?: () => void;
}

/**
 * Touch fixes for the @ list on phones:
 *  - a tap blurs the editor, and quill-mention closes the list when the caret is gone, before the tap can pick.
 *    While a finger is on the list, keep it open.
 *  - insert the person from the list's own data. quill-mention's pick reads HTML data attributes and selects on
 *    mouseup, which a phone tap often never sends, so the @ disappears and no name is added.
 *  - a tap anywhere outside the list (and outside the editor) closes it.
 */
function wireMentionList(m: MentionModule): void {
  if (!m.__manilaTapWired) {
    m.__manilaTapWired = true;
    let startY = 0;
    let moved = false;
    let holding = false;
    let pickedAt = 0;
    const hide = m.hideMentionList.bind(m);
    m.__manilaHide = hide;
    m.hideMentionList = () => {
      if (holding) return;
      hide();
    };
    m.mentionContainer.addEventListener('touchstart', (e) => {
      holding = true;
      startY = e.touches[0]?.clientY ?? 0;
      moved = false;
    }, { passive: true });
    m.mentionContainer.addEventListener('touchmove', (e) => {
      if (Math.abs((e.touches[0]?.clientY ?? 0) - startY) > 8) moved = true;
    }, { passive: true });
    const finish = () => {
      holding = false;
    };
    m.mentionContainer.addEventListener('touchcancel', finish);
    m.mentionContainer.addEventListener('touchend', (e) => {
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
      m.insertItem({ ...item, denotationChar: '@' }, false);
      m.quill.focus();
    });
    m.mentionContainer.addEventListener(
      'mouseup',
      (e) => {
        if (Date.now() - pickedAt > 500) return;
        e.preventDefault();
        e.stopImmediatePropagation();
      },
      true,
    );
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
