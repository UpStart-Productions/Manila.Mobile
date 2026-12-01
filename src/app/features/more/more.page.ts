import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { IonContent, AlertController } from '@ionic/angular/standalone';
import { LucideAngularModule } from 'lucide-angular';
import { AuthService } from '../../core/auth.service';
import { PushService } from '../../core/push.service';
import { AppVersionService } from '../../core/app-version.service';
import { initials } from '../../shared/initials';
import { resolveAssetUrl } from '../../core/asset-url.util';
import { MainHeaderComponent } from '../../shared/main-header.component';
import { TenantService } from '../../core/tenant.service';
import { PickerFieldComponent } from '../../shared/sheets/picker-field.component';
import { TOOLS, ToolDef } from '../../core/tools';
import { canUseArea } from '../../core/models';
import { computed } from '@angular/core';
import { shellFor } from '../../core/shell';

@Component({
  selector: 'app-more',
  templateUrl: 'more.page.html',
  styleUrls: ['more.page.scss'],
  imports: [LucideAngularModule, MainHeaderComponent, PickerFieldComponent, IonContent],
})
export class MorePage {
  private readonly push = inject(PushService);
  readonly tenant = inject(TenantService);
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
  /** Only the tools this person's role and workspace allow, like the web app's menu. */
  readonly tools = computed(() => TOOLS.filter((t) => canUseArea(this.user(), t.area)));
  readonly tenantOptions = computed(() =>
    this.tenant.tenants().map((t) => ({ id: t.slug, label: t.name })),
  );

  constructor(
    private readonly authService: AuthService,
    private readonly appVersionService: AppVersionService,
    private readonly router: Router,
    private readonly alerts: AlertController,
  ) {}

  open(t: ToolDef): void {
    void this.router.navigateByUrl(t.route ?? `/tabs/tools/${t.key}`);
  }

  onTenant(slug: string): void {
    void this.tenant.switchTo(slug);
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
