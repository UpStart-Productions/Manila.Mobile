import { bootstrapApplication } from '@angular/platform-browser';
import { importProvidersFrom } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { RouteReuseStrategy, provideRouter, withPreloading, PreloadAllModules } from '@angular/router';
import { IonicRouteStrategy, provideIonicAngular } from '@ionic/angular/standalone';
import {
  LucideAngularModule,
  Building2,
  FolderKanban,
  ListChecks,
  Menu,
  ChevronRight,
  Mail,
  Phone,
  Globe,
  MapPin,
  Circle,
  CircleCheck,
  MessageSquare,
  Paperclip,
  CalendarDays,
  LogOut,
  Inbox,
  CloudOff,
  Lock,
  FolderOpen,
  ListTree,
  UserRound,
  ShieldCheck,
  Info,
} from 'lucide-angular';

import { routes } from './app/app.routes';
import { AppComponent } from './app/app.component';
import { authInterceptor } from './app/core/auth.interceptor';

bootstrapApplication(AppComponent, {
  providers: [
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    provideIonicAngular({ mode: 'ios' }),
    provideRouter(routes, withPreloading(PreloadAllModules)),
    provideHttpClient(withInterceptors([authInterceptor])),
    importProvidersFrom(
      LucideAngularModule.pick({
        Building2,
        FolderKanban,
        ListChecks,
        Menu,
        ChevronRight,
        Mail,
        Phone,
        Globe,
        MapPin,
        Circle,
        CircleCheck,
        MessageSquare,
        Paperclip,
        CalendarDays,
        LogOut,
        Inbox,
        CloudOff,
        Lock,
        FolderOpen,
        ListTree,
        UserRound,
        ShieldCheck,
        Info,
      }),
    ),
  ],
});
