import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./features/auth/login.page').then((m) => m.LoginPage),
    canActivate: [guestGuard],
  },

  // Full-screen screens opened from a tab: back button, no tab bar (see tabs.routes.ts).
  {
    path: 'accounts',
    canActivate: [authGuard],
    loadComponent: () => import('./features/accounts/accounts-list.page').then((m) => m.AccountsListPage),
  },
  {
    path: 'accounts/:id',
    canActivate: [authGuard],
    loadComponent: () => import('./features/accounts/account-detail.page').then((m) => m.AccountDetailPage),
  },
  {
    path: 'accounts/:accountId/projects/:id',
    canActivate: [authGuard],
    loadComponent: () => import('./features/projects/project-detail.page').then((m) => m.ProjectDetailPage),
  },
  {
    path: 'projects',
    canActivate: [authGuard],
    loadComponent: () => import('./features/projects/projects-list.page').then((m) => m.ProjectsListPage),
  },
  {
    path: 'projects/:id',
    canActivate: [authGuard],
    loadComponent: () => import('./features/projects/project-detail.page').then((m) => m.ProjectDetailPage),
  },
  {
    path: 'time/reports',
    canActivate: [authGuard],
    loadComponent: () => import('./features/time/time-reports.page').then((m) => m.TimeReportsPage),
  },
  {
    path: 'tasks/:id',
    canActivate: [authGuard],
    loadComponent: () => import('./features/tasks/task-detail.page').then((m) => m.TaskDetailPage),
  },
  {
    path: 'invoices/:id',
    canActivate: [authGuard],
    loadComponent: () => import('./features/money/invoice-detail.page').then((m) => m.InvoiceDetailPage),
  },
  {
    path: 'expenses/new',
    canActivate: [authGuard],
    loadComponent: () => import('./features/money/expense-form.page').then((m) => m.ExpenseFormPage),
  },
  {
    path: 'tools/:key',
    canActivate: [authGuard],
    loadComponent: () => import('./features/more/web-tool.page').then((m) => m.WebToolPage),
  },

  {
    path: '',
    loadChildren: () => import('./tabs/tabs.routes').then((m) => m.routes),
    canActivate: [authGuard],
  },
];
