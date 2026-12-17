import { Component, OnDestroy, computed, inject, signal, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { IonButton, IonContent, IonInput, IonProgressBar, IonSpinner, IonTextarea, IonToggle, ToastController, ViewWillEnter } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { PickerFieldComponent } from '../../shared/sheets/picker-field.component';
import { PickOption } from '../../shared/sheets/picker-sheet.component';
import { CurrencyInputComponent } from '../../shared/fields/currency-input.component';
import { VisitsService } from '../../core/visits.service';
import { ReceiptCameraService, ReceiptCaptureError } from '../../core/receipt-camera.service';
import { FormAnswerNote, FormField, FormFileRef, FormSection, VisitDetail, VisitLogForm } from '../../core/models';
import { apiErrorMessage } from '../../shared/initials';
import { answerFails, formAnswerText, isFailable, measurementRangeText } from '../../core/form-formats';

const SAVE_DELAY_MS = 700;
/** One question per page: a picked dropdown answer moves on after this. */
const ADVANCE_DELAY_MS = 300;

type FormPage = { title: string | null; fields: FormField[] };

/**
 * Fill in a visit's checklist (a form attached to its visit type), every field type. Answers save as you go;
 * Submit finishes it, and a submitted checklist shows its answers read-only (Edit checklist reopens it). Photo
 * questions use the same camera flow as expense receipts. Inspection questions (Button bar, Measurement, Photo,
 * Attestation) work here too: a failing answer asks for its comment and photos, and a form that locks on submit
 * can't be reopened. The form's layout is followed while filling in: one section or one question per page (Back and
 * Next), collapsible sections (Tabs shows this way too, the phone has no room for tabs), or all on one page.
 * Submitted answers are always one page.
 */
@Component({
  selector: 'app-visit-form',
  imports: [FormsModule, NgTemplateOutlet, LucideAngularModule, DetailHeaderComponent, PickerFieldComponent, CurrencyInputComponent, IonButton, IonContent, IonInput, IonTextarea, IonToggle, IonSpinner, IonProgressBar],
  template: `
    <app-detail-header [backHref]="'/tabs/visits/' + visitId" [title]="form()?.formName"></app-detail-header>
    <ion-content class="manila-list-content">
      @if (form(); as f) {
        @if (f.submittedAt) {
          @if (f.lockedAt) {
            <p class="manila-note"><span class="manila-chip manila-chip--muted"><i-lucide name="lock" [size]="14"></i-lucide>Submitted and locked</span></p>
          }
          @for (s of f.sections; track s.id) {
            @if (f.sections.length > 1 && s.name) {
              <div class="manila-section-head">{{ s.name }}</div>
            }
            @if (answerRows(s.fields); as rows) {
              @if (rows.length) {
                <div class="manila-card manila-card--pad manila-facts manila-facts--stacked">
                  @for (r of rows; track r.id) {
                    <div>
                      {{ r.label }}<span class="manila-facts__value" [class.t-muted]="!r.text">{{ r.text || 'No answer' }}</span>
                      @if (r.failed) {
                        <span class="manila-chip manila-chip--alert manila-chip--invoice">Failed</span>
                      }
                      @if (r.note) {
                        <span class="manila-facts__value t-secondary">{{ r.note }}</span>
                      }
                    </div>
                  }
                </div>
              }
            }
          }
          @if (error()) {
            <p class="manila-error">{{ error() }}</p>
          }
          @if (canEdit() && !f.lockedAt) {
            <div class="manila-page-pad manila-form-actions">
              <ion-button expand="block" fill="outline" [disabled]="busy()" (click)="reopen()">
                @if (busy()) { <ion-spinner name="crescent"></ion-spinner> } @else { Edit checklist }
              </ion-button>
            </div>
          }
        } @else {
        @switch (mode()) {
          @case ('accordion') {
            @for (s of f.sections; track s.id) {
              <div class="manila-card manila-collapsible" [class.is-open]="openSection() === s.id">
                <button
                  type="button"
                  class="manila-row manila-collapsible__head"
                  (click)="openSection.set(openSection() === s.id ? null : s.id)"
                  [attr.aria-expanded]="openSection() === s.id"
                >
                  <i-lucide name="chevron-down" [size]="20" aria-hidden="true"></i-lucide>
                  <span class="manila-row__text">
                    <span class="manila-row__title">{{ s.name || 'Section ' + ($index + 1) }}</span>
                  </span>
                </button>
                @if (openSection() === s.id) {
                  <div class="manila-form">
                    <ng-container *ngTemplateOutlet="fieldsTpl; context: { $implicit: s.fields }"></ng-container>
                  </div>
                }
              </div>
            }
          }
          @case ('paged') {
            @if (page(); as p) {
              <div class="manila-page-pad">
                <p class="t-caption t-muted">Step {{ step() + 1 }} of {{ pages().length }}</p>
                <ion-progress-bar [value]="(step() + 1) / pages().length"></ion-progress-bar>
              </div>
              @if (p.title) {
                <div class="manila-section-head">{{ p.title }}</div>
              }
              <div class="manila-card manila-card--pad manila-form">
                <ng-container *ngTemplateOutlet="fieldsTpl; context: { $implicit: p.fields }"></ng-container>
              </div>
            }
          }
          @default {
            @for (s of f.sections; track s.id) {
              @if (f.sections.length > 1 && s.name) {
                <div class="manila-section-head">{{ s.name }}</div>
              }
              <div class="manila-card manila-card--pad manila-form">
                <ng-container *ngTemplateOutlet="fieldsTpl; context: { $implicit: s.fields }"></ng-container>
              </div>
            }
          }
        }

        @if (error()) {
          <p class="manila-error">{{ error() }}</p>
        }
        <div class="manila-page-pad manila-form-actions">
          @if (hasNext()) {
            <ion-button expand="block" (click)="next()">Next</ion-button>
          } @else if (canEdit()) {
            <ion-button expand="block" [disabled]="busy()" (click)="submit()">
              @if (busy()) { <ion-spinner name="crescent"></ion-spinner> } @else { Submit }
            </ion-button>
          }
          @if (mode() === 'paged' && step() > 0) {
            <ion-button expand="block" fill="clear" (click)="back()">Back</ion-button>
          }
        </div>
        }
      } @else if (loadError()) {
        <div class="manila-state"><p>{{ loadError() }}</p></div>
      } @else {
        <div class="manila-state"><p>Loading…</p></div>
      }
    </ion-content>

    <ng-template #fieldsTpl let-fields>
        @for (q of fields; track q.id) {
          @switch (q.type) {
            @case ('CONTENT') {
              <div class="manila-field t-body" [innerHTML]="q.name"></div>
            }
            @case ('TOGGLE') {
              <label class="manila-field manila-field--row">
                <span class="manila-field__label">{{ q.name }}@if (q.required) {<span class="manila-required-dot" aria-label="Required"></span>}</span>
                <ion-toggle [ngModel]="toggleOn(q)" (ngModelChange)="setToggle(q, $event)"></ion-toggle>
              </label>
            }
            @case ('CHECKBOX') {
              <label class="manila-field manila-field--row">
                <span class="manila-field__label">{{ q.name }}@if (q.required) {<span class="manila-required-dot" aria-label="Required"></span>}</span>
                <ion-toggle [ngModel]="answers()[q.id] === true" (ngModelChange)="set(q, $event ? true : null)"></ion-toggle>
              </label>
            }
            @case ('SINGLE_SELECT') {
              <app-picker-field [label]="q.name" [options]="optionsOf(q)" [value]="text(q)" noneLabel="No answer" (valueChange)="pick(q, $event || null)"></app-picker-field>
            }
            @case ('MULTI_SELECT') {
              <div class="manila-field">
                <span class="manila-field__label">{{ q.name }}@if (q.required) {<span class="manila-required-dot" aria-label="Required"></span>}</span>
                @for (o of q.options; track o.id) {
                  <label class="manila-field manila-field--row">
                    <span class="manila-field__label">{{ o.label }}</span>
                    <ion-toggle [checked]="picked(q, o.id)" (ionChange)="toggleOption(q, o.id, $any($event).detail.checked)"></ion-toggle>
                  </label>
                }
              </div>
            }
            @case ('LONG_TEXT') {
              <label class="manila-field">
                <span class="manila-field__label">{{ q.name }}@if (q.required) {<span class="manila-required-dot" aria-label="Required"></span>}</span>
                <ion-textarea [value]="text(q)" [autoGrow]="true" [rows]="2" autocapitalize="sentences" (ionInput)="set(q, $any($event).detail.value || null)"></ion-textarea>
              </label>
            }
            @case ('CURRENCY') {
              <label class="manila-field">
                <span class="manila-field__label">{{ q.name }}@if (q.required) {<span class="manila-required-dot" aria-label="Required"></span>}</span>
                <app-currency-input [ngModel]="answers()[q.id] ?? null" (ngModelChange)="set(q, $event)"></app-currency-input>
              </label>
            }
            @case ('FILE') {
              <div class="manila-field">
                <span class="manila-field__label">{{ q.name }}@if (q.required) {<span class="manila-required-dot" aria-label="Required"></span>}</span>
                @for (file of filesOf(q); track file.key) {
                  <div class="manila-row">
                    <span class="manila-tile"><i-lucide name="check" [size]="18"></i-lucide></span>
                    <span class="manila-row__text"><span class="manila-row__sub">{{ file.name }}</span></span>
                  </div>
                }
                <button type="button" class="manila-btn manila-btn--soft manila-btn--pill" [disabled]="uploading() === q.id" (click)="takePhoto(q)">
                  @if (uploading() === q.id) {
                    <ion-spinner name="crescent"></ion-spinner>
                  } @else {
                    <i-lucide name="camera" [size]="18"></i-lucide>{{ filesOf(q).length && !q.multiple ? 'Retake photo' : filesOf(q).length ? 'Add another photo' : 'Take photo' }}
                  }
                </button>
              </div>
            }
            @case ('BUTTON_BAR') {
              <div class="manila-field">
                <span class="manila-field__label">{{ q.name }}@if (q.required) {<span class="manila-required-dot" aria-label="Required"></span>}</span>
                <div class="manila-choice-row" role="radiogroup" [attr.aria-label]="q.name">
                  @for (o of q.options; track o.id) {
                    <button
                      type="button"
                      role="radio"
                      class="manila-choice"
                      [class.manila-choice--on]="answers()[q.id] === o.id"
                      [attr.data-color]="o.color || 'gray'"
                      [attr.aria-checked]="answers()[q.id] === o.id"
                      (click)="set(q, answers()[q.id] === o.id ? null : o.id)"
                    >{{ o.label }}</button>
                  }
                </div>
              </div>
            }
            @case ('MEASUREMENT') {
              <label class="manila-field">
                <span class="manila-field__label">{{ q.name }}@if (q.required) {<span class="manila-required-dot" aria-label="Required"></span>}</span>
                <ion-input type="number" inputmode="decimal" [value]="text(q)" (ionInput)="setTyped(q, $any($event).detail.value)">
                  @if (q.measurement?.unit) {
                    <span slot="end" class="t-secondary t-muted">{{ q.measurement?.unit }}</span>
                  }
                </ion-input>
                @if (range(q); as r) {
                  <p class="manila-field-hint t-secondary t-muted">OK: {{ r }}</p>
                }
              </label>
            }
            @case ('PHOTO') {
              <div class="manila-field">
                <span class="manila-field__label">{{ q.name }}@if (q.required) {<span class="manila-required-dot" aria-label="Required"></span>}</span>
                @for (file of filesOf(q); track file.key) {
                  <div class="manila-row">
                    <span class="manila-tile"><i-lucide name="check" [size]="18"></i-lucide></span>
                    <span class="manila-row__text"><span class="manila-row__sub">{{ file.name }}</span></span>
                    <button type="button" class="manila-btn manila-btn--text" [attr.aria-label]="'Remove ' + file.name" (click)="removeFile(q, file.key)"><i-lucide name="x" [size]="18"></i-lucide></button>
                  </div>
                }
                <button type="button" class="manila-btn manila-btn--soft manila-btn--pill" [disabled]="uploading() === q.id" (click)="takePhoto(q)">
                  @if (uploading() === q.id) {
                    <ion-spinner name="crescent"></ion-spinner>
                  } @else {
                    <i-lucide name="camera" [size]="18"></i-lucide>{{ filesOf(q).length && !q.multiple ? 'Retake photo' : filesOf(q).length ? 'Add another photo' : 'Take photo' }}
                  }
                </button>
              </div>
            }
            @case ('ATTESTATION') {
              <div class="manila-field">
                <span class="manila-field__label">{{ q.name }}@if (q.required) {<span class="manila-required-dot" aria-label="Required"></span>}</span>
                <p class="t-body">{{ q.attestationText || 'I confirm: ' + q.name + '.' }}</p>
                <label class="manila-field manila-field--row">
                  <span class="manila-field__label">I confirm</span>
                  <ion-toggle [ngModel]="attested(q)" (ngModelChange)="set(q, $event ? true : null)"></ion-toggle>
                </label>
                @if (attestedText(q); as t) {
                  <p class="manila-field-hint t-secondary t-muted">{{ t }}</p>
                }
              </div>
            }
            @case ('GROUP') {
              <div class="manila-field">
                <span class="manila-field__label">{{ q.name }}</span>
                <p class="t-secondary t-muted">Fill in this part in Manila on the web.</p>
              </div>
            }
            @default {
              <label class="manila-field">
                <span class="manila-field__label">{{ q.name }}@if (q.required) {<span class="manila-required-dot" aria-label="Required"></span>}</span>
                <ion-input
                  [type]="q.type === 'NUMBER' ? 'number' : q.type === 'DATE' ? 'date' : q.type === 'PHONE' ? 'tel' : 'text'"
                  [inputmode]="q.type === 'NUMBER' ? 'decimal' : q.type === 'PHONE' || q.type === 'SSN' ? 'numeric' : undefined"
                  [value]="text(q)"
                  (ionInput)="setTyped(q, $any($event).detail.value)"
                ></ion-input>
              </label>
            }
          }
          @if (q.helpText && q.type !== 'CONTENT') {
            <p class="manila-field-hint t-secondary t-muted">{{ q.helpText }}</p>
          }
          @if (failing(q)) {
            <div class="manila-fail-note">
              <span class="manila-fail-note__title">{{ q.type === 'MEASUREMENT' ? 'Out of range' : 'Failed' }}: {{ failAsk(q) }}</span>
              <ion-textarea
                [value]="noteOf(q).comment ?? ''"
                [autoGrow]="true"
                [rows]="2"
                autocapitalize="sentences"
                placeholder="What's wrong?"
                [attr.aria-label]="'Comment on ' + q.name"
                (ionInput)="setComment(q, $any($event).detail.value)"
              ></ion-textarea>
              @for (file of noteOf(q).photos ?? []; track file.key) {
                <div class="manila-row">
                  <span class="manila-tile"><i-lucide name="check" [size]="18"></i-lucide></span>
                  <span class="manila-row__text"><span class="manila-row__sub">{{ file.name }}</span></span>
                  <button type="button" class="manila-btn manila-btn--text" [attr.aria-label]="'Remove ' + file.name" (click)="removeNotePhoto(q, file.key)"><i-lucide name="x" [size]="18"></i-lucide></button>
                </div>
              }
              <button type="button" class="manila-btn manila-btn--soft manila-btn--pill" [disabled]="uploading() === 'note:' + q.id" (click)="takeNotePhoto(q)">
                @if (uploading() === 'note:' + q.id) {
                  <ion-spinner name="crescent"></ion-spinner>
                } @else {
                  <i-lucide name="camera" [size]="18"></i-lucide>{{ (noteOf(q).photos ?? []).length ? 'Add another photo' : 'Take photo' }}
                }
              </button>
            </div>
          }
        }
    </ng-template>
  `,
})
export class VisitFormPage implements OnDestroy, ViewWillEnter {
  private readonly visitsService = inject(VisitsService);
  private readonly camera = inject(ReceiptCameraService);
  private readonly toasts = inject(ToastController);
  private readonly params = inject(ActivatedRoute).snapshot.paramMap;
  readonly visitId = this.params.get('id') ?? '';
  private readonly formId = this.params.get('formId') ?? '';

  readonly visit = signal<VisitDetail | null>(null);
  readonly form = signal<VisitLogForm | null>(null);
  readonly answers = signal<Record<string, unknown>>({});
  /** fieldId -> the comment and photos on a failing answer. */
  readonly notes = signal<Record<string, FormAnswerNote>>({});
  readonly loadError = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly uploading = signal<string | null>(null);

  private recordId: string | null = null;
  private changed: Record<string, unknown> = {};
  private changedNotes: Record<string, FormAnswerNote | null> = {};
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private saving: Promise<void> | null = null;
  /** Submitting or reopening. */
  readonly busy = signal(false);
  private readonly content = viewChild(IonContent);

  readonly mode = computed<'page' | 'paged' | 'accordion'>(() => {
    const layout = this.form()?.layout;
    if (layout === 'steps' || layout === 'questions') return 'paged';
    if (layout === 'accordion' || layout === 'tabs') return 'accordion';
    return 'page';
  });
  /** Paged layouts: a section per page, or a question (or text block) per page. */
  readonly pages = computed<FormPage[]>(() => {
    const f = this.form();
    if (!f) return [];
    const titled = (s: FormSection) => (f.sections.length > 1 && s.name ? s.name : null);
    if (f.layout === 'questions') return f.sections.reduce<FormPage[]>((all, s) => all.concat(s.fields.map((q) => ({ title: titled(s), fields: [q] }))), []);
    return f.sections.filter((s) => s.fields.length).map((s) => ({ title: titled(s), fields: s.fields }));
  });
  readonly step = signal(0);
  readonly page = computed(() => this.pages()[Math.min(this.step(), this.pages().length - 1)] ?? null);
  readonly hasNext = computed(() => this.mode() === 'paged' && this.step() < this.pages().length - 1);
  /** Collapsible sections: the open one (the first to start). */
  readonly openSection = signal<string | null>(null);

  /** Questions that take an answer (not text blocks or repeating groups). */
  private readonly questions = computed(() =>
    (this.form()?.sections ?? []).reduce<FormField[]>((all, s) => all.concat(s.fields), []).filter((q) => q.type !== 'CONTENT' && q.type !== 'GROUP'),
  );

  /** Whoever can work the service can submit or reopen its checklists (not once it's cancelled). */
  readonly canEdit = computed(() => {
    const v = this.visit();
    return !!v && v.canWork && v.status !== 'CANCELLED';
  });

  ionViewWillEnter(): void {
    void this.load();
  }

  ngOnDestroy(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    void this.flush().catch(() => undefined);
  }

  /** A section's questions with their answers as text (submitted view; text blocks left out). */
  answerRows(fields: FormField[]): { id: string; label: string; text: string; failed: boolean; note: string }[] {
    return fields
      .filter((q) => q.type !== 'CONTENT')
      .map((q) => {
        const n = this.notes()[q.id];
        const photos = n?.photos?.length ? `${n.photos.length} ${n.photos.length === 1 ? 'photo' : 'photos'}` : '';
        return {
          id: q.id,
          label: q.name,
          text: formAnswerText(q, this.answers()[q.id]),
          failed: answerFails(q, this.answers()[q.id]),
          note: [n?.comment, photos].filter(Boolean).join(' · '),
        };
      });
  }

  range(q: FormField): string {
    return measurementRangeText(q.measurement);
  }

  attested(q: FormField): boolean {
    const v = this.answers()[q.id];
    return v === true || (!!v && typeof v === 'object' && (v as { confirmed?: unknown }).confirmed === true);
  }

  /** "Confirmed by Pat on Dec 1, 2026, 10:00 AM" once the server has recorded it. */
  attestedText(q: FormField): string {
    const v = this.answers()[q.id];
    return v && typeof v === 'object' ? formAnswerText(q, v) : '';
  }

  failing(q: FormField): boolean {
    return isFailable(q) && answerFails(q, this.answers()[q.id]);
  }

  /** What a failing answer asks for. */
  failAsk(q: FormField): string {
    if (q.commentOnFail && q.photoOnFail) return 'add a comment and a photo';
    if (q.commentOnFail) return 'add a comment';
    if (q.photoOnFail) return 'add a photo';
    return 'add a comment or photo if it helps';
  }

  noteOf(q: FormField): FormAnswerNote {
    return this.notes()[q.id] ?? {};
  }

  setComment(q: FormField, raw: string | null | undefined): void {
    this.setNote(q, { ...this.noteOf(q), comment: (raw ?? '').toString() });
  }

  removeNotePhoto(q: FormField, key: string): void {
    this.setNote(q, { ...this.noteOf(q), photos: (this.noteOf(q).photos ?? []).filter((p) => p.key !== key) });
  }

  removeFile(q: FormField, key: string): void {
    const next = this.filesOf(q).filter((f) => f.key !== key);
    this.set(q, next.length ? next : null);
  }

  async takeNotePhoto(q: FormField): Promise<void> {
    try {
      const shot = await this.camera.capture('prompt');
      if (!shot) return;
      this.uploading.set('note:' + q.id);
      const ref = await firstValueFrom(this.visitsService.uploadFormPhoto(this.formId, shot.blob, shot.fileName));
      this.setNote(q, { ...this.noteOf(q), photos: [...(this.noteOf(q).photos ?? []), ref] });
    } catch (err) {
      await this.toast(err instanceof ReceiptCaptureError ? err.message : 'The photo did not upload. Try again.');
    } finally {
      this.uploading.set(null);
    }
  }

  private setNote(q: FormField, note: FormAnswerNote): void {
    const clean: FormAnswerNote = {
      ...(note.comment?.trim() ? { comment: note.comment } : {}),
      ...(note.photos?.length ? { photos: note.photos } : {}),
    };
    const empty = !clean.comment && !clean.photos?.length;
    this.notes.update((n) => {
      const next = { ...n };
      if (empty) delete next[q.id];
      else next[q.id] = clean;
      return next;
    });
    this.changedNotes[q.id] = empty ? null : { comment: clean.comment ?? '', photos: clean.photos ?? [] };
    this.scheduleSave();
  }

  optionsOf(q: FormField): PickOption[] {
    return q.options.map((o) => ({ id: o.id, label: o.label }));
  }

  text(q: FormField): string {
    const v = this.answers()[q.id];
    return v == null ? '' : String(v);
  }

  /** Toggle row: ion-toggle needs ngModel; saved values may be boolean. */
  toggleOn(q: FormField): boolean {
    return this.answers()[q.id] === true;
  }

  setToggle(q: FormField, on: boolean): void {
    this.set(q, on);
  }

  picked(q: FormField, optionId: string): boolean {
    const v = this.answers()[q.id];
    return Array.isArray(v) && v.includes(optionId);
  }

  filesOf(q: FormField): FormFileRef[] {
    const v = this.answers()[q.id];
    return Array.isArray(v) ? (v as FormFileRef[]) : [];
  }

  toggleOption(q: FormField, optionId: string, on: boolean): void {
    const current = (this.answers()[q.id] as string[] | undefined) ?? [];
    const next = on ? [...new Set([...current, optionId])] : current.filter((id) => id !== optionId);
    this.set(q, next.length ? next : null);
  }

  /** Typed answers: numbers as numbers, empty as cleared. */
  setTyped(q: FormField, raw: string | null | undefined): void {
    const value = (raw ?? '').toString();
    if (!value.trim()) return this.set(q, null);
    if (q.type === 'NUMBER' || q.type === 'MEASUREMENT') {
      const n = Number(value);
      return this.set(q, Number.isFinite(n) ? n : null);
    }
    this.set(q, value);
  }

  /** Dropdown answer; one question per page moves on by itself once something is picked. */
  pick(q: FormField, value: string | null): void {
    this.set(q, value);
    if (!value || this.form()?.layout !== 'questions') return;
    const at = this.step();
    setTimeout(() => {
      if (this.step() === at && this.hasNext()) this.next();
    }, ADVANCE_DELAY_MS);
  }

  set(q: FormField, value: unknown): void {
    this.answers.update((a) => ({ ...a, [q.id]: value }));
    this.changed[q.id] = value;
    this.scheduleSave();
  }

  private scheduleSave(): void {
    this.error.set(null);
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void this.flush().catch(() => undefined), SAVE_DELAY_MS);
  }

  async takePhoto(q: FormField): Promise<void> {
    try {
      const shot = await this.camera.capture('prompt');
      if (!shot) return;
      this.uploading.set(q.id);
      const upload = q.type === 'PHOTO' ? this.visitsService.uploadFormPhoto : this.visitsService.uploadFormFile;
      const ref = await firstValueFrom(upload.call(this.visitsService, this.formId, shot.blob, shot.fileName));
      this.set(q, q.multiple ? [...this.filesOf(q), ref] : [ref]);
    } catch (err) {
      await this.toast(err instanceof ReceiptCaptureError ? err.message : 'The photo did not upload. Try again.');
    } finally {
      this.uploading.set(null);
    }
  }

  /** Send pending answers (the visit's copy of the form is made on the first save). */
  private async flush(): Promise<void> {
    if (this.saving) await this.saving.catch(() => undefined);
    const values = this.changed;
    const notes = this.changedNotes;
    if (!Object.keys(values).length && !Object.keys(notes).length) return;
    this.changed = {};
    this.changedNotes = {};
    this.saving = (async () => {
      await this.ensureRecord();
      await firstValueFrom(this.visitsService.saveAnswers(this.recordId!, values, notes));
    })();
    try {
      await this.saving;
    } catch (err) {
      this.changed = { ...values, ...this.changed };
      this.changedNotes = { ...notes, ...this.changedNotes };
      this.error.set((err as { error?: { message?: string } })?.error?.message ?? 'Your last answer did not save. Check your connection.');
      throw err;
    } finally {
      this.saving = null;
    }
  }

  /** Finish the checklist: save what's pending, check required questions (the server checks too), then show the answers. */
  async submit(): Promise<void> {
    const f = this.form();
    if (!f || this.busy()) return;
    const problem = this.problemIn(this.questions());
    if (problem) {
      this.error.set(problem);
      return;
    }
    this.busy.set(true);
    try {
      if (this.saveTimer) clearTimeout(this.saveTimer);
      await this.flush();
      await this.ensureRecord();
      await firstValueFrom(this.visitsService.submitForm(this.recordId!));
      this.form.set({ ...f, submittedAt: new Date().toISOString() });
      this.error.set(null);
      await this.toast('Checklist submitted.');
      // Pick up what the server recorded: the lock, attestation names and times.
      await this.load();
    } catch (err) {
      this.error.set((err as { error?: { message?: string } })?.error?.message ?? 'Could not submit the checklist. Your answers are saved.');
    } finally {
      this.busy.set(false);
    }
  }

  /** Paged layouts: on to the next page once this one's required answers (and failed-answer notes) are in. */
  next(): void {
    const page = this.page();
    const problem = page && this.canEdit() ? this.problemIn(page.fields.filter((q) => q.type !== 'CONTENT' && q.type !== 'GROUP')) : null;
    if (problem) {
      this.error.set(problem);
      return;
    }
    this.error.set(null);
    this.goTo(this.step() + 1);
  }

  back(): void {
    this.error.set(null);
    this.goTo(this.step() - 1);
  }

  private goTo(step: number): void {
    this.step.set(Math.max(0, Math.min(step, this.pages().length - 1)));
    void this.content()?.scrollToTop(200);
  }

  /** What's still missing among these questions, as an error message; null when they're done. */
  private problemIn(questions: FormField[]): string | null {
    const missing = questions.filter((q) => q.required && !answerFilled(q, this.answers()[q.id]));
    if (missing.length) return `Answer the required questions first: ${missing.map((q) => q.name).join(', ')}.`;
    const notesNeeded = questions.filter((q) => {
      if (!this.failing(q)) return false;
      const n = this.noteOf(q);
      return (q.commentOnFail && !n.comment?.trim()) || (q.photoOnFail && !n.photos?.length);
    });
    if (notesNeeded.length) return `Failed answers need their comment or photo: ${notesNeeded.map((q) => q.name).join(', ')}.`;
    return null;
  }

  /** Back to In progress so the answers can change. */
  async reopen(): Promise<void> {
    const f = this.form();
    if (!f || !this.recordId || this.busy()) return;
    this.busy.set(true);
    try {
      await firstValueFrom(this.visitsService.reopenForm(this.recordId));
      this.form.set({ ...f, submittedAt: null });
      this.step.set(0);
      this.error.set(null);
    } catch (err) {
      this.error.set((err as { error?: { message?: string } })?.error?.message ?? 'Could not reopen the checklist.');
    } finally {
      this.busy.set(false);
    }
  }

  private async ensureRecord(): Promise<void> {
    if (this.recordId) return;
    const v = this.visit();
    if (!v) throw new Error('Service not loaded');
    this.recordId = (await firstValueFrom(this.visitsService.openForm(this.formId, v.clientId, v.id))).id;
  }

  private async load(): Promise<void> {
    try {
      const v = await firstValueFrom(this.visitsService.get(this.visitId));
      const f = v.forms.find((x) => x.formId === this.formId) ?? null;
      this.visit.set(v);
      this.form.set(f);
      this.answers.set(normalizeFormValues(f, f?.values ?? {}));
      this.notes.set({ ...(f?.notes ?? {}) });
      this.recordId = f?.recordId ?? null;
      if (f && !this.openSection()) this.openSection.set(f.sections[0]?.id ?? null);
      if (!f) this.loadError.set('This checklist is no longer on the service.');
    } catch (err) {
      this.loadError.set(apiErrorMessage(err, 'this checklist'));
    }
  }

  private async toast(message: string): Promise<void> {
    const t = await this.toasts.create({ message, duration: 2400, position: 'top' });
    await t.present();
  }
}

function isEmpty(v: unknown): boolean {
  return v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length);
}

/** Toggle: on or off counts as answered; everything else uses isEmpty. */
function answerFilled(q: FormField, v: unknown): boolean {
  if (q.type === 'TOGGLE') return v === true || v === false;
  return !isEmpty(v);
}

/** Coerce API toggle values so ion-toggle ngModel matches after load. */
function normalizeFormValues(form: VisitLogForm | null, values: Record<string, unknown>): Record<string, unknown> {
  if (!form) return { ...values };
  const out = { ...values };
  for (const s of form.sections) {
    for (const q of s.fields) {
    if (q.type !== 'TOGGLE' || !(q.id in out)) continue;
    const v = out[q.id];
    if (v === true || v === false) continue;
    if (v === 'true' || v === 1) out[q.id] = true;
    else if (v === 'false' || v === 0) out[q.id] = false;
    else delete out[q.id];
    }
  }
  return out;
}
