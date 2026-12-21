import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { TabsPage } from './tabs.page';
import { AuthService } from '../core/auth.service';
import { homeUrlFor, shellGuard } from '../core/shell';

/** The signed-in person's home: Home for the full app, Visits for crew (core/shell.ts). */
const toHome = () => homeUrlFor(inject(AuthService).currentUser());

/**
 * Tab roots plus full-screen drill-ins (back button, tab bar hidden on drill-ins — see tabs.page).
 * shellGuard keeps each shell to its own screens: crew reach only visits, time, invoices, expenses and me.
 */
export const routes: Routes = [
  {
    path: 'tabs',
    component: TabsPage,
    canActivateChild: [shellGuard],
    children: [
      { path: 'home', loadComponent: () => import('../features/home/home.page').then((m) => m.HomePage) },
      { path: 'tasks', loadComponent: () => import('../features/tasks/tasks.page').then((m) => m.TasksPage) },
      { path: 'time', loadComponent: () => import('../features/time/time.page').then((m) => m.TimePage) },
      { path: 'money', loadComponent: () => import('../features/money/money.page').then((m) => m.MoneyPage) },
      { path: 'more', loadComponent: () => import('../features/more/more.page').then((m) => m.MorePage) },
      { path: 'me', loadComponent: () => import('../features/more/more.page').then((m) => m.MorePage) },
      // Messages: the chat icon beside the bell (direct messages, service threads, older property topics).
      { path: 'messages', loadComponent: () => import('../features/messages/messages.page').then((m) => m.MessagesPage) },
      { path: 'messages/new', loadComponent: () => import('../features/messages/new-message.page').then((m) => m.NewMessagePage) },
      { path: 'messages/service/:visitId', loadComponent: () => import('../features/messages/conversation.page').then((m) => m.ConversationPage) },
      { path: 'messages/:id', loadComponent: () => import('../features/messages/conversation.page').then((m) => m.ConversationPage) },
      { path: 'visits', loadComponent: () => import('../features/visits/visits.page').then((m) => m.VisitsPage) },
      { path: 'visits/properties/:clientId/messages', loadComponent: () => import('../features/visits/property-topics.page').then((m) => m.PropertyTopicsPage) },
      { path: 'visits/properties/:clientId/messages/new', loadComponent: () => import('../features/visits/property-topic-new.page').then((m) => m.PropertyTopicNewPage) },
      // An older topic link (notifications from before Messages): the topic is a conversation now.
      { path: 'visits/properties/:clientId/messages/:topicId', redirectTo: '/tabs/messages/:topicId', pathMatch: 'full' },
      { path: 'visits/properties/:clientId', loadComponent: () => import('../features/visits/property-detail.page').then((m) => m.PropertyDetailPage) },
      { path: 'visits/:id', loadComponent: () => import('../features/visits/visit-detail.page').then((m) => m.VisitDetailPage) },
      { path: 'visits/:id/forms/:formId', loadComponent: () => import('../features/visits/visit-form.page').then((m) => m.VisitFormPage) },
      { path: 'tools/:key', loadComponent: () => import('../features/more/web-tool.page').then((m) => m.WebToolPage) },
      { path: 'tasks/:id', loadComponent: () => import('../features/tasks/task-detail.page').then((m) => m.TaskDetailPage) },
      { path: 'invoices', loadComponent: () => import('../features/money/invoices.page').then((m) => m.InvoicesPage) },
      { path: 'invoices/mine', loadComponent: () => import('../features/money/my-invoices.page').then((m) => m.MyInvoicesPage) },
      { path: 'invoices/new', loadComponent: () => import('../features/money/invoice-builder.page').then((m) => m.InvoiceBuilderPage) },
      { path: 'invoices/:id/edit', loadComponent: () => import('../features/money/invoice-builder.page').then((m) => m.InvoiceBuilderPage) },
      { path: 'invoices/:id', loadComponent: () => import('../features/money/invoice-detail.page').then((m) => m.InvoiceDetailPage) },
      { path: 'expenses', loadComponent: () => import('../features/money/my-expenses.page').then((m) => m.MyExpensesPage) },
      { path: 'expenses/new', loadComponent: () => import('../features/money/expense-form.page').then((m) => m.ExpenseFormPage) },
      { path: 'expenses/:id/edit', loadComponent: () => import('../features/money/expense-form.page').then((m) => m.ExpenseFormPage) },
      { path: 'expenses/:id', loadComponent: () => import('../features/money/expense-detail.page').then((m) => m.ExpenseDetailPage) },
      { path: 'time/reports', loadComponent: () => import('../features/time/time-reports.page').then((m) => m.TimeReportsPage) },
      { path: 'bookings', loadComponent: () => import('../features/bookings/bookings-list.page').then((m) => m.BookingsListPage) },
      { path: 'properties', loadComponent: () => import('../features/properties/properties-list.page').then((m) => m.PropertiesListPage) },
      { path: 'properties/:clientId', loadComponent: () => import('../features/properties/property-office.page').then((m) => m.PropertyOfficePage) },
      { path: 'people', loadComponent: () => import('../features/people/people-list.page').then((m) => m.PeopleListPage) },
      { path: 'accounts', loadComponent: () => import('../features/accounts/accounts-list.page').then((m) => m.AccountsListPage) },
      {
        path: 'accounts/:accountId/projects/:id/tasks',
        loadComponent: () => import('../features/projects/project-tasks.page').then((m) => m.ProjectTasksPage),
      },
      { path: 'accounts/:accountId/projects/:id', loadComponent: () => import('../features/projects/project-detail.page').then((m) => m.ProjectDetailPage) },
      { path: 'accounts/:id', loadComponent: () => import('../features/accounts/account-detail.page').then((m) => m.AccountDetailPage) },
      { path: 'projects', loadComponent: () => import('../features/projects/projects-list.page').then((m) => m.ProjectsListPage) },
      { path: 'projects/:id/tasks', loadComponent: () => import('../features/projects/project-tasks.page').then((m) => m.ProjectTasksPage) },
      { path: 'projects/:id', loadComponent: () => import('../features/projects/project-detail.page').then((m) => m.ProjectDetailPage) },
      { path: '', pathMatch: 'full', redirectTo: toHome },
    ],
  },
  { path: '', pathMatch: 'full', redirectTo: toHome },
];
