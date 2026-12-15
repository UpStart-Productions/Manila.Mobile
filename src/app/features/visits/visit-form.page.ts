import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { IonButton, IonContent, IonInput, IonSpinner, IonTextarea, IonToggle, ToastController, ViewWillEnter } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { DetailHeaderComponent } from '../../shared/detail-header.component';
import { PickerFieldComponent } from '../../shared/sheets/picker-field.component';
import { PickOption } from '../../shared/sheets/picker-sheet.component';
import { CurrencyInputComponent } from '../../shared/fields/currency-input.component';
import { VisitsService } from '../../core/visits.service';
import { ReceiptCameraService, ReceiptCaptureError } from '../../core/receipt-camera.service';
import { FormField, FormFileRef, VisitDetail, VisitLogForm } from '../../core/models';
import { apiErrorMessage } from '../../shared/initials';
import { formAnswerText } from '../../core/form-formats';

const SAVE_DELAY_MS = 700;

/**
 * Fill in a visit's checklist (a form attached to its visit type), every field type. Answers save as you go;
 * Submit finishes it, and a submitted checklist shows its answers read-only (Edit checklist reopens it). Photo
 * questions use the same camera flow as expense receipts.
 */
@Component({
  selector: 'app-visit-form',
  imports: [FormsModule, LucideAngularModule, DetailHeaderComponent, PickerFieldComponent, CurrencyInputComponent, IonButton, IonContent, IonInput, IonTextarea, IonToggle, IonSpinner],
  template: `
    <app-detail-header [backHref]="'/tabs/visits/' + visitId" [title]="form()?.formName"></app-detail-header>
    <ion-content class="manila-list-content">
      @if (form(); as f) {
        @if (f.submittedAt) {
          @for (s of f.sections; track s.id) {
            @if (f.sections.length > 1 && s.name) {
              <div class="manila-section-head">{{ s.name }}</div>
            }
            @if (answerRows(s.fields); as rows) {
              @if (rows.length) {
                <div class="manila-card manila-card--pad manila-facts manila-facts--stacked">
                  @for (r of rows; track r.id) {
                    <div>{{ r.label }}<span class="manila-facts__value" [class.t-muted]="!r.text">{{ r.text || 'No answer' }}</span></div>
                  }
                </div>
              }
            }
          }
          @if (error()) {
            <p class="manila-error">{{ error() }}</p>
          }
          @if (canEdit()) {
            <div class="manila-page-pad manila-form-actions">
              <ion-button expand="block" fill="outline" [disabled]="busy()" (click)="reopen()">
                @if (busy()) { <ion-spinner name="crescent"></ion-spinner> } @else { Edit checklist }
              </ion-button>
            </div>
          }
        } @else {
        @for (s of f.sections; track s.id) {
          @if (f.sections.length > 1 && s.name) {
            <div class="manila-section-head">{{ s.name }}</div>
          }
          <div class="manila-card manila-card--pad manila-form">
            @for (q of s.fields; track q.id) {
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
                  <app-picker-field [label]="q.name" [options]="optionsOf(q)" [value]="text(q)" noneLabel="No answer" (valueChange)="set(q, $event || null)"></app-picker-field>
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
            }
          </div>
        }

        @if (error()) {
          <p class="manila-error">{{ error() }}</p>
        }
        @if (canEdit()) {
          <div class="manila-page-pad manila-form-actions">
            <ion-button expand="block" [disabled]="busy()" (click)="submit()">
              @if (busy()) { <ion-spinner name="crescent"></ion-spinner> } @else { Submit }
            </ion-button>
          </div>
        }
        }
      } @else if (loadError()) {
        <div class="manila-state"><p>{{ loadError() }}</p></div>
      } @else {
        <div class="manila-state"><p>Loading…</p></div>
      }
    </ion-content>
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
  readonly loadError = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly uploading = signal<string | null>(null);

  private recordId: string | null = null;
  private changed: Record<string, unknown> = {};
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private saving: Promise<void> | null = null;
  /** Submitting or reopening. */
  readonly busy = signal(false);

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
  answerRows(fields: FormField[]): { id: string; label: string; text: string }[] {
    return fields.filter((q) => q.type !== 'CONTENT').map((q) => ({ id: q.id, label: q.name, text: formAnswerText(q, this.answers()[q.id]) }));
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
    if (q.type === 'NUMBER') {
      const n = Number(value);
      return this.set(q, Number.isFinite(n) ? n : null);
    }
    this.set(q, value);
  }

  set(q: FormField, value: unknown): void {
    this.answers.update((a) => ({ ...a, [q.id]: value }));
    this.changed[q.id] = value;
    this.error.set(null);
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void this.flush().catch(() => undefined), SAVE_DELAY_MS);
  }

  async takePhoto(q: FormField): Promise<void> {
    try {
      const shot = await this.camera.capture('prompt');
      if (!shot) return;
      this.uploading.set(q.id);
      const ref = await firstValueFrom(this.visitsService.uploadFormFile(this.formId, shot.blob, shot.fileName));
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
    if (!Object.keys(values).length) return;
    this.changed = {};
    this.saving = (async () => {
      await this.ensureRecord();
      await firstValueFrom(this.visitsService.saveAnswers(this.recordId!, values));
    })();
    try {
      await this.saving;
    } catch (err) {
      this.changed = { ...values, ...this.changed };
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
    const missing = this.questions().filter((q) => q.required && !answerFilled(q, this.answers()[q.id]));
    if (missing.length) {
      this.error.set(`Answer the required questions first: ${missing.map((q) => q.name).join(', ')}.`);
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
    } catch (err) {
      this.error.set((err as { error?: { message?: string } })?.error?.message ?? 'Could not submit the checklist. Your answers are saved.');
    } finally {
      this.busy.set(false);
    }
  }

  /** Back to In progress so the answers can change. */
  async reopen(): Promise<void> {
    const f = this.form();
    if (!f || !this.recordId || this.busy()) return;
    this.busy.set(true);
    try {
      await firstValueFrom(this.visitsService.reopenForm(this.recordId));
      this.form.set({ ...f, submittedAt: null });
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
      this.recordId = f?.recordId ?? null;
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
