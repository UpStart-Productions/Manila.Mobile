import { bootstrapApplication } from '@angular/platform-browser';
import { importProvidersFrom } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { RouteReuseStrategy, provideRouter, withPreloading, PreloadAllModules } from '@angular/router';
import { IonicRouteStrategy, provideIonicAngular } from '@ionic/angular/standalone';
import { LucideAngularModule, icons } from 'lucide-angular';

import { routes } from './app/app.routes';

import { AppComponent } from './app/app.component';
import { authInterceptor } from './app/core/auth.interceptor';
import { addIcons } from 'ionicons';
import { close, trash } from 'ionicons/icons';

addIcons({ close, trash });

bootstrapApplication(AppComponent, {
  providers: [
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    // scrollPadding off: core/keyboard-layout.ts shrinks the whole app above the keyboard, so Ionic's
    // own keyboard padding inside ion-content would double it.
    provideIonicAngular({ mode: 'ios', scrollPadding: false }),
    provideRouter(routes, withPreloading(PreloadAllModules)),
    provideHttpClient(withInterceptors([authInterceptor])),
    // Full Lucide set so admin-picked icons (expense categories, etc.) render without a fixed registry.
    importProvidersFrom(LucideAngularModule.pick(icons)),
  ],
});