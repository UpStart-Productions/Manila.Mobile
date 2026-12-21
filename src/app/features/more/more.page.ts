import { Component, inject } from '@angular/core';
import { ViewWillEnter } from '@ionic/angular/standalone';
import { Router } from '@angular/router';
import { IonContent, IonSpinner, IonToggle, AlertController, ToastController } from '@ionic/angular/standalone';
import { firstValueFrom } from 'rxjs';
import { signal } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { ReceiptCameraService, ReceiptCaptureError } from '../../core/receipt-camera.service';
import { LucideAngularModule } from 'lucide-angular';
import { AuthService } from '../../core/auth.service';
import { PushService } from '../../core/push.service';
import { AppVersionService } from '../../core/app-version.service';
import { initials, personColor } from '../../shared/initials';
import { resolveAssetUrl } from '../../core/asset-url.util';
import { MainHeaderComponent } from '../../shared/main-header.component';
import { TenantService } from '../../core/tenant.service';
import { PickerFieldComponent } from '../../shared/sheets/picker-field.component';
import { TOOLS, ToolDef } from '../../core/tools';
import { NavTabsService, toolTab } from '../../core/nav-tabs.service';
import { OverlaysService, type MenuItem } from '../../core/overlays.service';
import { LongPressDirective } from '../../shared/long-press.directive';
import { canUseArea } from '../../core/models';
import { computed } from '@angular/core';
import { homeUrlFor, shellFor } from '../../core/shell';
import { AppLockService, LOCK_AFTER_MS, UNLOCK_GRACE_MS } from '../../core/app-lock.service';
import { ImpersonationService } from '../../core/impersonation.service';
import { PickOption } from '../../shared/sheets/picker-sheet.component';

@Component({
  selector: 'app-more',
  templateUrl: 'more.page.html',
  styleUrls: ['more.page.scss'],
  imports: [LucideAngularModule, MainHeaderComponent, PickerFieldComponent, LongPressDirective, IonContent, IonSpinner, IonToggle],
})
export class MorePage implements ViewWillEnter {
  private readonly push = inject(PushService);
  private readonly api = inject(ApiService);
  private readonly camera = inject(ReceiptCameraService);
  private readonly toasts = inject(ToastController);
  readonly color = personColor;
  readonly avatarBusy = signal(false);
  readonly tenant = inject(TenantService);
  readonly appLock = inject(AppLockService);
  readonly unlockGraceHours = UNLOCK_GRACE_MS / 3600000;
  readonly lockAfterMinutes = LOCK_AFTER_MS / 60000;
  readonly initials = initials;
  readonly resolveAssetUrl = resolveAssetUrl;
  /** "Owner" from the tenant role, else ADMIN/USER in plain words. */
  readonly roleLabel = computed(() => {
    const u = this.user();
    if (!u) return '';
    if (u.roleName) return u.roleName;
    return u.role === 'ADMIN' ? 'Admin' : u.role === 'USER' ? 'Team member' : u.role.charAt(0) + u.role.slice(1).toLowerCase();
  });
  readonly user = this.authService.currentUser;
  /** Crew open this screen as Me: their profile, workspace and log out, without the Tools grid. */
  readonly isCrew = computed(() => shellFor(this.user()) === 'crew');
  readonly title = computed(() => (this.isCrew() ? 'Me' : 'More'));
  readonly appVersion = this.appVersionService.snapshot;
  private readonly navTabs = inject(NavTabsService);
  private readonly overlays = inject(OverlaysService);
  /** Only the tools this person's role and workspace allow, like the web app's menu, then any tab swapped off the nav bar. */
  readonly tools = computed<ToolDef[]>(() => [
    ...TOOLS.filter((t) => canUseArea(this.user(), t.area)),
    ...this.navTabs.offBar().map((tab) => ({ key: tab.id, label: tab.label, icon: tab.icon, area: '', route: `/tabs/${tab.id}`, webPath: '', blurb: '' })),
  ]);
  readonly tenantOptions = computed(() =>
    this.tenant.tenants().map((t) => ({ id: t.slug, label: t.name })),
  );
  readonly impersonation = inject(ImpersonationService);
  readonly impersonateOptions = signal<PickOption[]>([]);
  readonly impersonateBusy = signal(false);
  /** Super users only, and not while already viewing as someone else. */
  readonly showImpersonatePicker = computed(() => !!this.user()?.isSuper && !this.impersonation.active());
  readonly impersonating = computed(() => this.impersonation.active());
  readonly pushSupported = this.push.supported;
  readonly pushEnabled = signal(false);

  constructor(
    private readonly authService: AuthService,
    private readonly appVersionService: AppVersionService,
    private readonly router: Router,
    private readonly alerts: AlertController,
  ) {}

  ionViewWillEnter(): void {
    // Recover if tenant list never loaded (e.g. sync ran before /users/me on cold start).
    if (this.user() && this.tenant.tenants().length === 0) {
      void this.tenant.load();
    }
    if (this.showImpersonatePicker() && this.tenant.currentSlug()) {
      void this.loadImpersonateOptions();
    }
    if (this.pushSupported) void this.refreshPushEnabled();
  }

  private async refreshPushEnabled(): Promise<void> {
    this.pushEnabled.set(await this.push.isEnabled());
  }

  async onPush(event: Event): Promise<void> {
    const toggle = event.target as HTMLIonToggleElement;
    const wantOn = toggle.checked;
    const ok = await this.push.setEnabled(wantOn);
    if (wantOn && !ok) {
      toggle.checked = false;
      const t = await this.toasts.create({
        message: 'Allow notifications in Settings to get alerts on this phone.',
        duration: 3200,
        position: 'top',
      });
      await t.present();
    }
    await this.refreshPushEnabled();
  }

  open(t: ToolDef): void {
    void this.router.navigateByUrl(t.route ?? `/tabs/tools/${t.key}`);
  }

  /** Long-press a tool: pick which nav bar tab it replaces (Home and More stay put). */
  async pinToNavBar(t: ToolDef): Promise<void> {
    const tab = toolTab(t);
    if (!tab) {
      const toast = await this.toasts.create({ message: `${t.label} can go on the nav bar once it has its own screen.`, duration: 2400, position: 'top' });
      await toast.present();
      return;
    }
    const items: MenuItem[] = this.navTabs.middle().map((slot, i) => ({
      label: slot.label,
      icon: slot.icon,
      selected: slot.id === tab.id,
      handler: () => this.navTabs.place(tab, i),
    }));
    if (this.navTabs.customized()) {
      items.push({ label: 'Reset nav bar', icon: 'rotate-ccw', group: 'reset', handler: () => this.navTabs.reset() });
    }
    await this.overlays.openMenu(items, { title: `Put ${t.label} on the nav bar`, subtitle: 'Choose the tab it replaces' });
  }

  /** Take or pick a photo, shrink it to a small square-ish JPEG, and save it as your avatar (same as the web app). */
  async changeAvatar(): Promise<void> {
    try {
      const shot = await this.camera.capture('prompt');
      if (!shot) return;
      this.avatarBusy.set(true);
      const fileBase64 = await shrinkToBase64(shot.blob, 512);
      await firstValueFrom(this.api.post('/users/me/avatar', { fileBase64, mimeType: 'image/jpeg' }));
      await this.authService.loadCurrentUser();
    } catch (err) {
      const reason = (err as { error?: { message?: string } })?.error?.message;
      const t = await this.toasts.create({
        message: err instanceof ReceiptCaptureError ? err.message : `Your photo did not save. ${reason ?? 'Try again.'}`,
        duration: 2400,
        position: 'top',
      });
      await t.present();
    } finally {
      this.avatarBusy.set(false);
    }
  }

  /** Turning it on asks for Face ID once first; if that fails the switch flips back. */
  async onAppLock(event: Event): Promise<void> {
    const toggle = event.target as HTMLIonToggleElement;
    if (!toggle.checked) {
      await this.appLock.disable();
      return;
    }
    if (!(await this.appLock.enable())) toggle.checked = false;
  }

  onTenant(slug: string): void {
    void this.tenant.switchTo(slug).then(() => {
      if (this.showImpersonatePicker()) void this.loadImpersonateOptions();
    });
  }

  async onImpersonate(userId: string): Promise<void> {
    if (!userId) return;
    const row = this.impersonateOptions().find((o) => o.id === userId);
    if (!row) return;
    this.impersonation.start(userId, row.label);
    await this.authService.loadCurrentUser();
    await this.tenant.load();
    await this.router.navigateByUrl(homeUrlFor(this.authService.currentUser()), { replaceUrl: true });
  }

  async stopImpersonating(): Promise<void> {
    this.impersonation.stop();
    await this.authService.loadCurrentUser();
    await this.tenant.load();
    await this.router.navigateByUrl(homeUrlFor(this.authService.currentUser()), { replaceUrl: true });
  }

  private async loadImpersonateOptions(): Promise<void> {
    const me = this.user();
    if (!me?.isSuper) return;
    this.impersonateBusy.set(true);
    try {
      const res = await firstValueFrom(this.api.get<{ users: ImpersonateUserRow[] }>('/users'));
      const options = res.users
        .filter((u) => u.isActive && u.id !== me.id)
        .map((u) => ({
          id: u.id,
          label: u.name?.trim() || u.email,
          sub: u.email,
          sub2: listUserRoleLabel(u),
          person: true,
          avatarUrl: u.avatarUrl,
        }));
      options.sort((a, b) => a.label.localeCompare(b.label));
      this.impersonateOptions.set(options);
    } catch {
      this.impersonateOptions.set([]);
    } finally {
      this.impersonateBusy.set(false);
    }
  }

  async signOut(): Promise<void> {
    const alert = await this.alerts.create({
      header: 'Log out of Manila?',
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Log out',
          role: 'destructive',
          handler: async () => {
            await this.push.stop();
            await this.authService.signOutUser();
            await this.router.navigateByUrl('/login', { replaceUrl: true });
          },
        },
      ],
    });
    await alert.present();
  }
}

interface ImpersonateUserRow {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  role: string;
  roleName: string | null;
  isActive: boolean;
}

function listUserRoleLabel(u: ImpersonateUserRow): string {
  if (u.roleName) return u.roleName;
  if (u.role === 'ADMIN') return 'Admin';
  if (u.role === 'USER') return 'Team member';
  return u.role.charAt(0) + u.role.slice(1).toLowerCase();
}

/** A photo as base64 JPEG, at most `max` pixels on its longest side (an avatar needs no more; keeps the upload small). */
async function shrinkToBase64(blob: Blob, max: number): Promise<string> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('That photo could not be read.'));
      el.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
  } finally {
    URL.revokeObjectURL(url);
  }
}
