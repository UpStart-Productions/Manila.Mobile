import { Routes } from '@angular/router';
import { TabsPage } from './tabs.page';
import { HOME_URL } from '../core/auth.guard';

export const routes: Routes = [
  {
    path: 'tabs',
    component: TabsPage,
    children: [
      {
        path: 'accounts',
        loadComponent: () => import('../features/accounts/accounts-list.page').then((m) => m.AccountsListPage),
      },
      {
        path: 'accounts/:id',
        loadComponent: () => import('../features/accounts/account-detail.page').then((m) => m.AccountDetailPage),
      },
      {
        path: 'accounts/:accountId/projects/:id',
        loadComponent: () => import('../features/projects/project-detail.page').then((m) => m.ProjectDetailPage),
      },
      {
        path: 'projects',
        loadComponent: () => import('../features/projects/projects-list.page').then((m) => m.ProjectsListPage),
      },
      {
        path: 'projects/:id',
        loadComponent: () => import('../features/projects/project-detail.page').then((m) => m.ProjectDetailPage),
      },
      {
        path: 'tasks',
        loadComponent: () => import('../features/tasks/tasks.page').then((m) => m.TasksPage),
      },
      {
        path: 'more',
        loadComponent: () => import('../features/more/more.page').then((m) => m.MorePage),
      },
      { path: '', redirectTo: HOME_URL, pathMatch: 'full' },
    ],
  },
  { path: '', redirectTo: HOME_URL, pathMatch: 'full' },
];
