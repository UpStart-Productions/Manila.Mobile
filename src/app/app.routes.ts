import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./features/auth/login.page').then((m) => m.LoginPage),
    canActivate: [guestGuard],
  },
  // Invite email link: set your name and password (LoginPage's invite step). Open to anyone; the token is the key.
  {
    path: 'accept-invite',
    loadComponent: () => import('./features/auth/login.page').then((m) => m.LoginPage),
  },
  { path: 'accounts/:accountId/projects/:id', redirectTo: 'tabs/accounts/:accountId/projects/:id', pathMatch: 'full' },
  { path: 'accounts/:id', redirectTo: 'tabs/accounts/:id', pathMatch: 'full' },
  { path: 'bookings', redirectTo: 'tabs/bookings', pathMatch: 'full' },
  { path: 'people/:id', redirectTo: 'tabs/people', pathMatch: 'full' },
  { path: 'people', redirectTo: 'tabs/people', pathMatch: 'full' },
  { path: 'accounts', redirectTo: 'tabs/accounts', pathMatch: 'full' },
  { path: 'projects/:id', redirectTo: 'tabs/projects/:id', pathMatch: 'full' },
  { path: 'projects', redirectTo: 'tabs/projects', pathMatch: 'full' },
  { path: 'tasks/:id', redirectTo: 'tabs/tasks/:id', pathMatch: 'full' },
  { path: 'invoices/:id', redirectTo: 'tabs/invoices/:id', pathMatch: 'full' },
  { path: 'messages/:id', redirectTo: 'tabs/messages/:id', pathMatch: 'full' },
  { path: 'messages', redirectTo: 'tabs/messages', pathMatch: 'full' },
  { path: 'visits/:id', redirectTo: 'tabs/visits/:id', pathMatch: 'full' },
  { path: 'visits', redirectTo: 'tabs/visits', pathMatch: 'full' },
  { path: 'expenses/new', redirectTo: 'tabs/expenses/new', pathMatch: 'full' },
  { path: 'expenses/:id', redirectTo: 'tabs/expenses/:id', pathMatch: 'full' },
  { path: 'time/reports', redirectTo: 'tabs/time/reports', pathMatch: 'full' },
  { path: 'tools/:key', redirectTo: 'tabs/tools/:key', pathMatch: 'full' },
  {
    path: '',
    loadChildren: () => import('./tabs/tabs.routes').then((m) => m.routes),
    canActivate: [authGuard],
  },
];