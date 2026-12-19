import { Component, Input, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Browser } from '@capacitor/browser';
import { firstValueFrom } from 'rxjs';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonTitle,
  IonToolbar,
  IonSpinner,
  ModalController,
} from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { PipelineService } from '../../core/pipeline.service';
import { PipelineBoard, PipelineCard, money } from '../../core/models';
import { apiErrorMessage } from '../../shared/initials';
import { lastContactLabel, longDateOnly } from './my-week.util';

const STAGE_LABELS: Record<string, string> = {
  NEW_LEAD: 'New Lead',
  DISCOVERY: 'Discovery',
  PROPOSAL_SENT: 'Proposal Sent',
  ON_HOLD: 'On Hold',
};

/** Read-only pipeline card from My week (no web login). */
@Component({
  selector: 'app-pipeline-card-sheet',
  imports: [LucideAngularModule, IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent, IonSpinner],
  template: `
    <ion-header class="manila-surface">
      <ion-toolbar>
        <ion-title>Pipeline</ion-title>
        <ion-buttons slot="end">
          <ion-button (click)="close()" aria-label="Close"><i-lucide name="x" [size]="24"></i-lucide></ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content class="manila-surface">
      @if (card(); as c) {
        <div class="manila-hero">
          <h1>{{ c.organization }}</h1>
          @if (pipelineName() || laneName()) {
            <div class="manila-chip-row">
              @if (pipelineName()) {
                <span class="manila-chip manila-chip--status manila-chip--muted">
                  <i-lucide name="square-kanban" [size]="14"></i-lucide>{{ pipelineName() }}
                </span>
              }
              @if (laneName()) {
                <span class="manila-chip manila-chip--status manila-chip--outline">{{ laneName() }}</span>
              }
            </div>
          }
          <div class="manila-chip-row">
            @if (c.phone) {
              <a class="manila-chip" [href]="'tel:' + c.phone"><i-lucide name="phone" [size]="14"></i-lucide>Call</a>
            }
            @if (c.email) {
              <a class="manila-chip" [href]="'mailto:' + c.email"><i-lucide name="mail" [size]="14"></i-lucide>Email</a>
            }
            @if (websiteHref(); as href) {
              <button type="button" class="manila-chip manila-chip--outline" (click)="openWebsite(href)">
                <i-lucide name="globe" [size]="14"></i-lucide>Website
              </button>
            }
            @if (c.clientId) {
              <button type="button" class="manila-chip" (click)="openAccount(c.clientId!)">
                <i-lucide name="building-2" [size]="14"></i-lucide>{{ c.client?.name || 'Account' }}
              </button>
            }
          </div>
        </div>
        <div class="manila-page-pad">
          <div class="manila-facts manila-facts--stacked">
            @if (c.nextAction || dueLabel()) {
              <div>
                Next step
                <span class="manila-facts__value">
                  @if (c.nextAction) {
                    {{ c.nextAction }}
                  } @else {
                    —
                  }
                  @if (dueLabel()) {
                    <span class="t-secondary"> · Follow up {{ dueLabel() }}</span>
                  }
                </span>
              </div>
            }
            <div>
              Last contact
              <span class="manila-facts__value">{{ lastContactLabel(c.lastContactDate) }}</span>
            </div>
            @if (c.primaryContact) {
              <div>Person<span class="manila-facts__value">{{ c.primaryContact }}</span></div>
            }
            @if (c.warmConnection) {
              <div>Warm intro<span class="manila-facts__value">{{ c.warmConnection }}</span></div>
            }
            @if (c.estimatedValue != null) {
              <div>Value<span class="manila-facts__value">{{ money(c.estimatedValue) }}</span></div>
            }
            @if (closeLabel()) {
              <div>Expected close<span class="manila-facts__value">{{ closeLabel() }}</span></div>
            }
            @if (c.category) {
              <div>Category<span class="manila-facts__value">{{ c.category }}</span></div>
            }
            @if (c.source) {
              <div>Source<span class="manila-facts__value">{{ c.source }}</span></div>
            }
          </div>
        </div>
      } @else if (error()) {
        <div class="manila-state">
          <div class="manila-state-icon"><i-lucide name="cloud-off" [size]="26"></i-lucide></div>
          <h2>This card did not load</h2>
          <p>{{ error() }}</p>
        </div>
      } @else {
        <div class="manila-state"><ion-spinner name="crescent"></ion-spinner></div>
      }
    </ion-content>
  `,
})
export class PipelineCardSheet implements OnInit {
  @Input() leadId = '';

  private readonly modal = inject(ModalController);
  private readonly pipeline = inject(PipelineService);
  private readonly router = inject(Router);

  readonly money = money;
  readonly lastContactLabel = lastContactLabel;
  readonly card = signal<PipelineCard | null>(null);
  readonly error = signal<string | null>(null);
  private readonly boards = signal<PipelineBoard[]>([]);

  readonly pipelineName = computed(() => {
    const c = this.card();
    if (!c) return '';
    if (c.pipeline?.name) return c.pipeline.name;
    const id = c.pipelineId;
    if (!id) return '';
    return this.boards().find((p) => p.id === id)?.name ?? '';
  });

  readonly laneName = computed(() => this.resolveLaneName(this.card()));

  readonly dueLabel = computed(() => {
    const raw = longDateOnly(this.card()?.nextActionDate);
    if (!raw) return '';
    return raw.replace(/^[^:]+,\s*/, '');
  });

  readonly closeLabel = computed(() => {
    const raw = longDateOnly(this.card()?.expectedCloseDate);
    if (!raw) return '';
    return raw.replace(/^[^:]+,\s*/, '');
  });

  readonly websiteHref = computed(() => normalizeWebsite(this.card()?.website));

  ngOnInit(): void {
    void this.load();
  }

  close(): void {
    void this.modal.dismiss();
  }

  async openAccount(clientId: string): Promise<void> {
    await this.modal.dismiss();
    await this.router.navigate(['/tabs/accounts', clientId]);
  }

  async openWebsite(url: string): Promise<void> {
    await Browser.open({ url });
  }

  private resolveLaneName(c: PipelineCard | null): string {
    if (!c) return '';
    if (c.pipelineStage?.name) return c.pipelineStage.name;
    const stageId = c.stageId;
    if (stageId) {
      for (const p of this.boards()) {
        const lane = p.stages.find((s) => s.id === stageId);
        if (lane) return lane.name;
      }
    }
    if (stageId) return '';
    return STAGE_LABELS[c.stage] ?? c.stage.replace(/_/g, ' ');
  }

  private async load(): Promise<void> {
    try {
      const [card, boards] = await Promise.all([
        firstValueFrom(this.pipeline.get(this.leadId)),
        firstValueFrom(this.pipeline.list()).catch(() => [] as PipelineBoard[]),
      ]);
      this.card.set(card);
      this.boards.set(boards);
      this.error.set(null);
    } catch (err) {
      this.error.set(apiErrorMessage(err, 'this card'));
    }
  }
}

function normalizeWebsite(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}