import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';

/** Canonical production origin used while prerendering (no window available). */
const SITE_URL = 'https://import-guard.alamgeer-dev.workers.dev';
const DEFAULT_IMAGE = '/og-image.png';

interface PageSeo {
  title: string;
  description: string;
  robots?: string;
}

const INDEXABLE: PageSeo = {
  title: 'ImportGuard — Stop Import Errors Before They Happen',
  description: 'Validate, diagnose and repair CSV files before importing into Shopify, WooCommerce, HubSpot, Salesforce or Magento. Free online validator with a corrected file.',
};

const PAGES: Record<string, PageSeo> = {
  '/': INDEXABLE,
  '/tools': {
    title: 'Free Data Import Tools — ImportGuard',
    description: 'Free CSV import tools for Shopify, WooCommerce, HubSpot, Salesforce and Magento. Validate fields, map columns, check types and repair encoding.',
  },
  '/validator': {
    title: 'Universal CSV Import Validator — ImportGuard',
    description: 'Diagnose any CSV before import: missing headers, invalid numbers, duplicate identifiers, mixed dates, encoding problems and a corrected file download.',
  },
  '/shopify-csv-validator': {
    title: 'Shopify Product CSV Validator — ImportGuard',
    description: 'Validate a Shopify product CSV: missing required fields, invalid prices, duplicate handles and SKUs, broken images and variant issues. Download a corrected file.',
  },
  '/woocommerce-csv-validator': {
    title: 'WooCommerce CSV Import Validator — ImportGuard',
    description: 'Validate a WooCommerce product CSV: missing SKUs, invalid prices, duplicate rows, broken images and category problems. Download a corrected file.',
  },
  '/hubspot-csv-validator': {
    title: 'HubSpot CSV Import Validator — ImportGuard',
    description: 'Validate a HubSpot contact CSV: missing required properties, invalid emails, duplicate records and formatting problems. Download a corrected file.',
  },
  '/salesforce-csv-validator': {
    title: 'Salesforce CSV Import Validator — ImportGuard',
    description: 'Validate a Salesforce lead or contact CSV. Check required fields, invalid emails, duplicate records and data types, then download a corrected file.',
  },
  '/magento-csv-validator': {
    title: 'Magento Product CSV Validator — ImportGuard',
    description: 'Validate a Magento product CSV: missing SKUs, invalid prices, duplicate rows, missing attributes and category problems. Download a corrected file.',
  },
  '/column-mapper': {
    title: 'CSV Column Mapping Tool — ImportGuard',
    description: 'Map messy CSV headers to a destination template. ImportGuard suggests the mapping, shows a live preview and exports a destination-ready file for your import.',
  },
  '/data-type-checker': {
    title: 'Data Type Checker — ImportGuard',
    description: 'Profile CSV columns for integers, decimals, dates, booleans and mixed text. Find numbers stored as text and inconsistent dates, then export a normalised CSV.',
  },
  '/encoding-repair': {
    title: 'Encoding & Formatting Repair — ImportGuard',
    description: 'Repair broken CSV encoding online. Fix mojibake, byte-order marks, stray spaces and inconsistent line endings with a live before-and-after preview.',
  },
  '/guides': {
    title: 'CSV Import Guides — ImportGuard',
    description: 'Practical guides to the CSV import errors people search for most, including missing headers, invalid prices, duplicate SKUs, mixed dates and encoding problems.',
  },
  '/pricing': {
    title: 'Pricing — ImportGuard',
    description: 'ImportGuard pricing: free single-file validation and a Pro plan for larger bulk jobs. No sign-up required for the online tools.',
  },
  '/about': {
    title: 'About & Privacy — ImportGuard',
    description: 'About ImportGuard: a privacy-first CSV validation and repair toolkit for Shopify, WooCommerce, HubSpot, Salesforce and Magento imports.',
  },
  '/login': {
    title: 'Sign in — ImportGuard',
    description: 'Sign in to ImportGuard to run bulk CSV validation jobs and download corrected files and reports.',
    robots: 'noindex, follow',
  },
  '/register': {
    title: 'Create account — ImportGuard',
    description: 'Create a free ImportGuard account to run bulk CSV validation jobs and keep your import reports together.',
    robots: 'noindex, follow',
  },
  '/dashboard': {
    title: 'Bulk Import Dashboard — ImportGuard',
    description: 'Your ImportGuard bulk import dashboard.',
    robots: 'noindex, nofollow',
  },
};

const NOT_FOUND: PageSeo = {
  title: 'Page not found — ImportGuard',
  description: 'The page you requested could not be found. Start from the CSV validator or browse the ImportGuard tool directory.',
  robots: 'noindex, follow',
};

@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly meta = inject(Meta);
  private readonly title = inject(Title);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private started = false;

  init(): void {
    if (this.started) return;
    this.started = true;
    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe(event => this.apply(event.urlAfterRedirects));
  }

  apply(url: string): void {
    const path = this.normalize(url);
    const page = PAGES[path] ?? NOT_FOUND;
    const origin = this.origin();
    const canonical = `${origin}${path === '/' ? '/' : path}`;
    const title = page.title;
    this.title.setTitle(title);

    this.meta.updateTag({ name: 'description', content: page.description });
    this.meta.updateTag({ name: 'robots', content: page.robots ?? 'index, follow, max-image-preview:large' });
    this.meta.updateTag({ property: 'og:type', content: 'website' });
    this.meta.updateTag({ property: 'og:site_name', content: 'ImportGuard' });
    this.meta.updateTag({ property: 'og:title', content: title });
    this.meta.updateTag({ property: 'og:description', content: page.description });
    this.meta.updateTag({ property: 'og:url', content: canonical });
    this.meta.updateTag({ property: 'og:image', content: `${origin}${DEFAULT_IMAGE}` });
    this.meta.updateTag({ property: 'og:image:alt', content: 'ImportGuard CSV import validator' });
    this.meta.updateTag({ name: 'twitter:card', content: 'summary_large_image' });
    this.meta.updateTag({ name: 'twitter:title', content: title });
    this.meta.updateTag({ name: 'twitter:description', content: page.description });
    this.meta.updateTag({ name: 'twitter:image', content: `${origin}${DEFAULT_IMAGE}` });

    let link = this.document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('rel', 'canonical');
      this.document.head.appendChild(link);
    }
    link.setAttribute('href', canonical);
  }

  private normalize(url: string): string {
    let path = (url || '/').split(/[?#]/)[0];
    if (!path.startsWith('/')) path = `/${path}`;
    if (path.length > 1) path = path.replace(/\/+$/, '');
    return path || '/';
  }

  private origin(): string {
    if (typeof window !== 'undefined' && window.location?.origin) return window.location.origin;
    return SITE_URL;
  }
}
