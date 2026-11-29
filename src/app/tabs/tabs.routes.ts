import { Routes } from '@angular/router';
import { TabsPage } from './tabs.page';
import { HOME_URL } from '../core/auth.guard';

/**
 * Only the top-level screens live under the tab bar. Everything opened from them (accounts,
 * projects, invoices, tools from More) is a route in app.routes.ts outside this layout, so it
 * shows full screen with a back button and no tab bar.
 */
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
      { path: '', redirectTo: HOME_URL, pathMatch: 'full' },
    ],
  },
  { path: '', redirectTo: HOME_URL, pathMatch: 'full' },
];
