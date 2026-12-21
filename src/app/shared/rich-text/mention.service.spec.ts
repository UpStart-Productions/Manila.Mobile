import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import Quill from 'quill';
import 'quill-mention/autoregister';
import { ApiService } from '../../core/api.service';
import { MentionService } from './mention.service';

/**
 * GUARD TEST for the phone @mention picker. It has broken and been "fixed" several times
 * (see the header of wireMentionList in mention.service.ts). These tests tap a name with real
 * touch events, the way a phone does, and check the name really lands in the text.
 * If one fails, the phone picker is broken: fix the code, never this test.
 */
describe('MentionService: tapping a name in the @ list (phone)', () => {
  const people = [
    { kind: 'user', id: 'user:1', label: 'Jeff Denton', firstName: 'Jeff', lastName: 'Denton', email: 'jeff@example.com', avatarUrl: null },
    { kind: 'user', id: 'user:2', label: 'Jenny Smith', firstName: 'Jenny', lastName: 'Smith', email: 'jenny@example.com', avatarUrl: null },
    { kind: 'contact', id: 'contact:3', label: 'Jerome Cleaner', email: null },
  ];

  let host: HTMLElement;
  let quill: Quill;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: ApiService, useValue: { get: () => of({ candidates: people }) } }],
    });
    const service = TestBed.inject(MentionService);
    host = document.createElement('div');
    document.body.appendChild(host);
    const editor = document.createElement('div');
    host.appendChild(editor);
    quill = new Quill(editor, {
      modules: { toolbar: false, mention: service.module({}, () => null) },
    });
  });

  afterEach(() => {
    document.querySelectorAll('.mention-suggest-container').forEach((el) => el.remove());
    host.remove();
  });

  /** Type text the way the keyboard does (a user change), with the caret at the end. */
  async function type(text: string): Promise<void> {
    quill.focus();
    const at = quill.getLength() - 1;
    quill.insertText(at, text, 'user');
    quill.setSelection(at + text.length, 0, 'user');
    await settle();
  }

  /** quill-mention searches 50 ms after a text change; the source answers on a promise. */
  function settle(ms = 120): Promise<void> {
    return new Promise((r) => setTimeout(r, ms));
  }

  function rows(): HTMLElement[] {
    return Array.from(document.querySelectorAll<HTMLElement>('.mention-suggest-container li[data-index]'));
  }

  function listOpen(): boolean {
    const box = document.querySelector<HTMLElement>('.mention-suggest-container');
    return !!box && box.isConnected && box.style.display !== 'none';
  }

  function touch(type: string, target: Element, y = 10): TouchEvent {
    const t = new Touch({ identifier: 1, target, clientX: 10, clientY: y });
    const ev = new TouchEvent(type, {
      bubbles: true,
      cancelable: true,
      touches: type === 'touchend' || type === 'touchcancel' ? [] : [t],
      targetTouches: type === 'touchend' || type === 'touchcancel' ? [] : [t],
      changedTouches: [t],
    });
    target.dispatchEvent(ev);
    return ev;
  }

  /** The text of the name inside the row (what a finger lands on). */
  function rowTarget(index: number): Element {
    const row = rows()[index];
    return row.querySelector('.manila-row__title') ?? row;
  }

  function mentions(): HTMLElement[] {
    return Array.from(quill.root.querySelectorAll<HTMLElement>('.mention'));
  }

  it('shows the people list after @', async () => {
    await type('Hi @je');
    expect(listOpen()).toBeTrue();
    expect(rows().length).toBe(3);
  });

  it('a tap on a name inserts that person and removes the typed @je', async () => {
    await type('Hi @je');
    const target = rowTarget(1);
    touch('touchstart', target);
    touch('touchend', target);
    await settle();

    const found = mentions();
    expect(found.length).toBe(1);
    expect(found[0].dataset['id']).toBe('user:2');
    expect(found[0].dataset['value']).toBe('Jenny Smith');
    expect(found[0].dataset['mentionType']).toBe('user');
    expect(found[0].textContent).toContain('Jenny Smith');
    expect(quill.getText()).not.toContain('@je');
    expect(quill.getText().startsWith('Hi ')).toBeTrue();
    expect(listOpen()).toBeFalse();
  });

  it('a tap right after a bare @ inserts the person', async () => {
    await type('@');
    const target = rowTarget(0);
    touch('touchstart', target);
    touch('touchend', target);
    await settle();
    expect(mentions().length).toBe(1);
    expect(mentions()[0].dataset['id']).toBe('user:1');
  });

  it('still inserts when the tap takes focus away from the editor (iOS)', async () => {
    await type('Hi @je');
    const target = rowTarget(0);
    touch('touchstart', target);
    // The phone moves focus off the text box as the finger lands: Quill reports no selection.
    quill.blur();
    await settle();
    touch('touchend', target);
    await settle();
    expect(mentions().length).toBe(1);
    expect(mentions()[0].dataset['id']).toBe('user:1');
    expect(quill.getText()).not.toContain('@je');
  });

  it('still inserts when the editor reports no selection at the moment of the tap', async () => {
    await type('Hi @je');
    const target = rowTarget(2);
    touch('touchstart', target);
    // Some web views drop the selection without a blur event.
    window.getSelection()?.removeAllRanges();
    quill.update('user');
    await settle();
    touch('touchend', target);
    await settle();
    expect(mentions().length).toBe(1);
    expect(mentions()[0].dataset['id']).toBe('contact:3');
  });

  it('never leaves the @ deleted with no name: the swap is one change', async () => {
    await type('Hi @je');
    const changes: string[] = [];
    quill.on('text-change', () => changes.push(quill.root.innerHTML));
    const target = rowTarget(0);
    touch('touchstart', target);
    touch('touchend', target);
    await settle();
    // No intermediate state where the @je is gone and the mention is not there yet.
    for (const html of changes) {
      const gone = !html.includes('@je');
      const hasMention = html.includes('class="mention"');
      expect(gone && !hasMention).withContext(html).toBeFalse();
    }
  });

  it('waits for the keyboard to finish the word (iOS predictive text), then inserts', async () => {
    await type('Hi @je');
    // The keyboard is composing "je" when the finger lands.
    quill.root.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, data: '' }));
    const target = rowTarget(0);
    touch('touchstart', target);
    touch('touchend', target);
    // The keyboard commits its word (here it autocompleted to "jef").
    quill.insertText(6, 'f', 'user');
    quill.root.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: 'jef' }));
    await settle(300);
    expect(mentions().length).toBe(1);
    expect(mentions()[0].dataset['id']).toBe('user:1');
    expect(quill.getText()).not.toContain('@');
    expect(quill.getText()).not.toContain('jef');
  });

  it('works for a second mention in the same text', async () => {
    await type('Hi @je');
    let target = rowTarget(0);
    touch('touchstart', target);
    touch('touchend', target);
    await settle();
    await type('and @je');
    target = rowTarget(1);
    touch('touchstart', target);
    touch('touchend', target);
    await settle();
    const found = mentions();
    expect(found.map((el) => el.dataset['id'])).toEqual(['user:1', 'user:2']);
    expect(quill.getText()).not.toContain('@je');
  });

  it('Enter on the keyboard picks the highlighted person', async () => {
    await type('Hi @jen');
    quill.root.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true } as KeyboardEventInit));
    await settle();
    expect(mentions().length).toBe(1);
    expect(quill.getText()).not.toContain('@jen');
  });

  it('a finger on the list does not take focus from the editor (keeps the keyboard up)', async () => {
    await type('Hi @je');
    const target = rowTarget(0);
    const down = new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'touch' });
    target.dispatchEvent(down);
    expect(down.defaultPrevented).withContext('pointerdown on the list must be preventDefault-ed for touch').toBeTrue();
    // A mouse is left to quill-mention (it picks on mouseup, which a prevented pointerdown would cancel).
    const mouse = new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'mouse' });
    target.dispatchEvent(mouse);
    expect(mouse.defaultPrevented).toBeFalse();
  });

  it('a phone tap that also sends mouse events inserts the name only once', async () => {
    await type('Hi @je');
    const target = rowTarget(0);
    touch('touchstart', target);
    touch('touchend', target);
    const li = target.closest('li') as HTMLElement | null;
    for (const type of ['mousedown', 'mouseup', 'click']) {
      (li ?? target).dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
    }
    await settle();
    expect(mentions().length).toBe(1);
  });

  it('dragging to scroll the list does not pick anyone', async () => {
    await type('Hi @je');
    const target = rowTarget(0);
    touch('touchstart', target, 10);
    touch('touchmove', target, 60);
    touch('touchend', target, 60);
    await settle();
    expect(mentions().length).toBe(0);
    expect(quill.getText()).toContain('@je');
  });

  it('a desktop click on a name still works', async () => {
    await type('Hi @je');
    const li = rows()[1];
    li.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    li.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
    await settle();
    expect(mentions().length).toBe(1);
    expect(mentions()[0].dataset['id']).toBe('user:2');
  });

  it('a tap outside the list and the editor closes the list and keeps the text', async () => {
    await type('Hi @je');
    expect(listOpen()).toBeTrue();
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    outside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    outside.remove();
    await settle();
    expect(listOpen()).toBeFalse();
    expect(quill.getText()).toContain('@je');
    expect(mentions().length).toBe(0);
  });
});
