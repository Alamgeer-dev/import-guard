import { Routes } from '@angular/router';
import { authGuard } from './core/auth.guard';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./pages/home.page').then(m => m.HomePage), title: 'ImportGuard — Stop Import Errors Before They Happen' },
  { path: 'tools', loadComponent: () => import('./pages/tools.page').then(m => m.ToolsPage), title: 'Free Data Import Tools — ImportGuard' },
  { path: 'tools.html', redirectTo: '/tools' },
  { path: 'validator', loadComponent: () => import('./pages/validator.page').then(m => m.ValidatorPage), data: { platform: 'generic' }, title: 'Universal CSV Import Validator — ImportGuard' },
  { path: 'shopify-csv-validator', loadComponent: () => import('./pages/validator.page').then(m => m.ValidatorPage), data: { platform: 'shopify' }, title: 'Shopify Product CSV Validator — ImportGuard' },
  { path: 'woocommerce-csv-validator', loadComponent: () => import('./pages/validator.page').then(m => m.ValidatorPage), data: { platform: 'woocommerce' }, title: 'WooCommerce CSV Import Validator — ImportGuard' },
  { path: 'hubspot-csv-validator', loadComponent: () => import('./pages/validator.page').then(m => m.ValidatorPage), data: { platform: 'hubspot' }, title: 'HubSpot CSV Import Checker — ImportGuard' },
  { path: 'salesforce-csv-validator', loadComponent: () => import('./pages/validator.page').then(m => m.ValidatorPage), data: { platform: 'salesforce' }, title: 'Salesforce CSV Import Validator — ImportGuard' },
  { path: 'magento-csv-validator', loadComponent: () => import('./pages/validator.page').then(m => m.ValidatorPage), data: { platform: 'magento' }, title: 'Magento Product CSV Validator — ImportGuard' },
  { path: 'column-mapper', loadComponent: () => import('./pages/mapper.page').then(m => m.MapperPage), title: 'CSV Column Mapping Tool — ImportGuard' },
  { path: 'data-type-checker', loadComponent: () => import('./pages/types.page').then(m => m.TypesPage), title: 'Data Type Checker — ImportGuard' },
  { path: 'encoding-repair', loadComponent: () => import('./pages/encoding.page').then(m => m.EncodingPage), title: 'Encoding & Formatting Repair — ImportGuard' },
  { path: 'guides', loadComponent: () => import('./pages/guides.page').then(m => m.GuidesPage), title: 'CSV Import Guides — ImportGuard' },
  { path: 'pricing', loadComponent: () => import('./pages/pricing.page').then(m => m.PricingPage), title: 'Pricing — ImportGuard' },
  { path: 'about', loadComponent: () => import('./pages/about.page').then(m => m.AboutPage), title: 'About & Privacy — ImportGuard' },
  { path: 'login', loadComponent: () => import('./pages/auth.page').then(m => m.AuthPage), data: { mode: 'login' }, title: 'Sign in — ImportGuard' },
  { path: 'register', loadComponent: () => import('./pages/auth.page').then(m => m.AuthPage), data: { mode: 'register' }, title: 'Create account — ImportGuard' },
  { path: 'dashboard', loadComponent: () => import('./pages/dashboard.page').then(m => m.DashboardPage), canActivate: [authGuard], title: 'Bulk Import Dashboard — ImportGuard' },
  { path: '**', loadComponent: () => import('./pages/not-found.page').then(m => m.NotFoundPage), title: 'Page not found — ImportGuard' }
];
