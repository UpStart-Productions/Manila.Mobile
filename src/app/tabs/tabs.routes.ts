import { Routes } from '@angular/router';
import { TabsPage } from './tabs.page';
import { HOME_URL } from '../core/auth.guard';

/** Tab roots plus full-screen drill-ins (back button, tab bar hidden on drill-ins — see tabs.page). */
export const routes: Routes = [
  {
    path: 'tabs',
    component: TabsPage,
    children: [
      { path: 'home', loadComponent: () => import('../features/home/home.page').then((m) => m.HomePage) },
      { path: 'tasks', loadComponent: () => import('../features/tasks/tasks.page').then((m) => m.TasksPage) },
      { path: 'time', loadComponent: () => import('../features/time/time.page').then((m) => m.TimePage) },
      { path: 'money', loadComponent: () => import('../features/money/money.page').then((m) => m.MoneyPage) },
      { path: 'more', loadComponent: () => import('../features/more/more.page').then((m) => m.MorePage) },
      { path: 'tools/:key', loadComponent: () => import('../features/more/web-tool.page').then((m) => m.WebToolPage) },
      { path: 'tasks/:id', loadComponent: () => import('../features/tasks/task-detail.page').then((m) => m.TaskDetailPage) },
      { path: 'invoices/:id', loadComponent: () => import('../features/money/invoice-detail.page').then((m) => m.InvoiceDetailPage) },
      { path: 'expenses/new', loadComponent: () => import('../features/money/expense-form.page').then((m) => m.ExpenseFormPage) },
      { path: 'time/reports', loadComponent: () => import('../features/time/time-reports.page').then((m) => m.TimeReportsPage) },
      { path: 'bookings', loadComponent: () => import('../features/bookings/bookings-list.page').then((m) => m.BookingsListPage) },
      { path: 'people', loadComponent: () => import('../features/people/people-list.page').then((m) => m.PeopleListPage) },
      { path: 'accounts', loadComponent: () => import('../features/accounts/accounts-list.page').then((m) => m.AccountsListPage) },
      { path: 'accounts/new', loadComponent: () => import('../features/accounts/account-form.page').then((m) => m.AccountFormPage) },
      { path: 'accounts/:accountId/projects/:id', loadComponent: () => import('../features/projects/project-detail.page').then((m) => m.ProjectDetailPage) },
      { path: 'accounts/:id', loadComponent: () => import('../features/accounts/account-detail.page').then((m) => m.AccountDetailPage) },
      { path: 'projects', loadComponent: () => import('../features/projects/projects-list.page').then((m) => m.ProjectsListPage) },
      { path: 'projects/:id', loadComponent: () => import('../features/projects/project-detail.page').then((m) => m.ProjectDetailPage) },
      { path: '', redirectTo: HOME_URL, pathMatch: 'full' },
    ],
  },
  { path: '', redirectTo: HOME_URL, pathMatch: 'full' },
];