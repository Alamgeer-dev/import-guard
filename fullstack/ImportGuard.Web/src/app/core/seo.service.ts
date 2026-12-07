import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { GUIDES_FAQ, GuideArticle, GuideFaq, guideBySlug } from './guides';
import { PlatformMeta, platformByKey } from './platforms';

/** Canonical production origin used while prerendering (no window available). */
const SITE_URL = 'https://import-guard.alamgeer-dev.workers.dev';
const SITE_NAME = 'ImportGuard';
const DEFAULT_IMAGE = '/og-image.png';
const LOGO_IMAGE = '/icon-512.png';
const DEFAULT_ROBOTS = 'index, follow, max-image-preview:large';

type PageKind = 'home' | 'tool' | 'article' | 'page';

interface PageSeo {
  title: string;
  description: string;
  robots?: string;
  crumb?: string;
  kind?: PageKind;
  /** Platform key for tool pages that have destination-specific FAQ data. */
  tool?: string;
  faq?: GuideFaq[];
}

const INDEXABLE: PageSeo = {
  title: 'ImportGuard — Stop Import Errors Before They Happen',
  description: 'Validate, diagnose and repair CSV files before importing into Shopify, WooCommerce, HubSpot, Salesforce or Magento. Free online validator with a corrected file.',
  crumb: 'Home',
  kind: 'home',
};

const PAGES: Record<string, PageSeo> = {
  '/': INDEXABLE,
  '/tools': {
    title: 'Free Data Import Tools — ImportGuard',
    description: 'Free CSV import tools for Shopify, WooCommerce, HubSpot, Salesforce and Magento. Validate fields, map columns, check types and repair encoding.',
    crumb: 'Tools',
  },
  '/validator': {
    title: 'Universal CSV Import Validator — ImportGuard',
    description: 'Diagnose any CSV before import: missing headers, invalid numbers, duplicate identifiers, mixed dates, encoding problems and a corrected file download.',
    crumb: 'CSV validator',
    kind: 'tool',
    tool: 'generic',
  },
  '/shopify-csv-validator': {
    title: 'Shopify Product CSV Validator — ImportGuard',
    description: 'Validate a Shopify product CSV: missing required fields, invalid prices, duplicate handles and SKUs, broken images and variant issues. Download a fixed file.',
    crumb: 'Shopify validator',
    kind: 'tool',
    tool: 'shopify',
  },
  '/woocommerce-csv-validator': {
    title: 'WooCommerce CSV Import Validator — ImportGuard',
    description: 'Validate a WooCommerce product CSV: missing SKUs, invalid prices, duplicate rows, broken images and category problems. Download a corrected file.',
    crumb: 'WooCommerce validator',
    kind: 'tool',
    tool: 'woocommerce',
  },
  '/hubspot-csv-validator': {
    title: 'HubSpot CSV Import Validator — ImportGuard',
    description: 'Validate a HubSpot contact CSV: missing required properties, invalid emails, duplicate records and formatting problems. Download a corrected file.',
    crumb: 'HubSpot validator',
    kind: 'tool',
    tool: 'hubspot',
  },
  '/salesforce-csv-validator': {
    title: 'Salesforce CSV Import Validator — ImportGuard',
    description: 'Validate a Salesforce lead or contact CSV. Check required fields, invalid emails, duplicate records and data types, then download a corrected file.',
    crumb: 'Salesforce validator',
    kind: 'tool',
    tool: 'salesforce',
  },
  '/magento-csv-validator': {
    title: 'Magento Product CSV Validator — ImportGuard',
    description: 'Validate a Magento product CSV: missing SKUs, invalid prices, duplicate rows, missing attributes and category problems. Download a corrected file.',
    crumb: 'Magento validator',
    kind: 'tool',
    tool: 'magento',
  },
  '/column-mapper': {
    title: 'CSV Column Mapping Tool — ImportGuard',
    description: 'Map messy CSV headers to a destination template. ImportGuard suggests the mapping, shows a live preview and exports a destination-ready file for your import.',
    crumb: 'Column mapper',
    kind: 'tool',
  },
  '/data-type-checker': {
    title: 'CSV Data Type Checker — Fix Mixed Dates & Numbers',
    description: 'Profile CSV columns for integers, decimals, dates, booleans and mixed text. Find numbers stored as text and inconsistent dates, then export a normalised CSV.',
    crumb: 'Data type checker',
    kind: 'tool',
  },
  '/encoding-repair': {
    title: 'Fix CSV Encoding — Repair Mojibake & BOM Online',
    description: 'Repair broken CSV encoding online. Fix mojibake, byte-order marks, stray spaces and inconsistent line endings with a live before-and-after preview.',
    crumb: 'Encoding repair',
    kind: 'tool',
  },
  '/guides': {
    title: 'CSV Import Guides — ImportGuard',
    description: 'Practical guides to the CSV import errors people search for most, including missing headers, invalid prices, duplicate SKUs, mixed dates and encoding problems.',
    crumb: 'Guides',
    faq: GUIDES_FAQ,
  },
  '/pricing': {
    title: 'ImportGuard Pricing — Free & Pro CSV Validation',
    description: 'ImportGuard pricing: free single-file validation and a Pro plan for larger bulk jobs. No sign-up required for the online tools.',
    crumb: 'Pricing',
  },
  '/about': {
    title: 'About & Privacy — ImportGuard',
    description: 'About ImportGuard: a privacy-first CSV validation and repair toolkit for Shopify, WooCommerce, HubSpot, Salesforce and Magento imports.',
    crumb: 'About',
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
  '/admin': {
    title: 'Admin — ImportGuard',
    description: 'Private ImportGuard administration console.',
    robots: 'noindex, nofollow',
  },
};

const NOT_FOUND: PageSeo = {
  title: 'Page not found — ImportGuard',
  description: 'The page you requested could not be found. Start from the CSV validator or browse the ImportGuard tool directory.',
  robots: 'noindex, follow',
};

function guideSeo(guide: GuideArticle): PageSeo {
  return {
    title: guide.seoTitle,
    description: guide.description,
    crumb: guide.shortTitle,
    kind: 'article',
    faq: guide.faqs,
  };
}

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
    const guide = this.guideFor(path);
    const page = guide ? guideSeo(guide) : (PAGES[path] ?? NOT_FOUND);
    const origin = this.origin();
    const canonical = `${origin}${path === '/' ? '/' : path}`;
    const title = page.title;
    const isArticle = page.kind === 'article';
    this.title.setTitle(title);

    this.meta.updateTag({ name: 'description', content: page.description });
    this.meta.updateTag({ name: 'robots', content: page.robots ?? DEFAULT_ROBOTS });
    this.meta.updateTag({ property: 'og:type', content: isArticle ? 'article' : 'website' });
    this.meta.updateTag({ property: 'og:site_name', content: SITE_NAME });
    this.meta.updateTag({ property: 'og:title', content: title });
    this.meta.updateTag({ property: 'og:description', content: page.description });
    this.meta.updateTag({ property: 'og:url', content: canonical });
    this.meta.updateTag({ property: 'og:image', content: `${origin}${DEFAULT_IMAGE}` });
    this.meta.updateTag({ property: 'og:image:alt', content: `${SITE_NAME} CSV import validator` });
    this.meta.updateTag({ name: 'twitter:card', content: 'summary_large_image' });
    this.meta.updateTag({ name: 'twitter:title', content: title });
    this.meta.updateTag({ name: 'twitter:description', content: page.description });
    this.meta.updateTag({ name: 'twitter:image', content: `${origin}${DEFAULT_IMAGE}` });

    if (guide) {
      this.meta.updateTag({ property: 'article:published_time', content: guide.published });
      this.meta.updateTag({ property: 'article:modified_time', content: guide.updated });
      this.meta.updateTag({ property: 'article:section', content: guide.category });
    } else {
      this.meta.removeTag('property="article:published_time"');
      this.meta.removeTag('property="article:modified_time"');
      this.meta.removeTag('property="article:section"');
    }

    let link = this.document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('rel', 'canonical');
      this.document.head.appendChild(link);
    }
    link.setAttribute('href', canonical);

    this.setJsonLd(this.buildJsonLd(origin, path, canonical, page, guide));
  }

  private buildJsonLd(
    origin: string,
    path: string,
    canonical: string,
    page: PageSeo,
    guide?: GuideArticle,
  ): Record<string, unknown> {
    const organizationId = `${origin}/#organization`;
    const websiteId = `${origin}/#website`;
    const graph: Record<string, unknown>[] = [
      {
        '@type': 'Organization',
        '@id': organizationId,
        name: SITE_NAME,
        url: `${origin}/`,
        logo: `${origin}${LOGO_IMAGE}`,
        description: 'CSV validation, diagnosis and repair tools for ecommerce and CRM imports.',
      },
      {
        '@type': 'WebSite',
        '@id': websiteId,
        url: `${origin}/`,
        name: SITE_NAME,
        description: 'CSV validation, diagnosis and repair tools for ecommerce and CRM imports.',
        inLanguage: 'en',
        publisher: { '@id': organizationId },
      },
    ];

    if (path !== '/') {
      const items = this.breadcrumbs(origin, path, page);
      graph.push({
        '@type': 'BreadcrumbList',
        itemListElement: items.map((item, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: item.name,
          item: item.item,
        })),
      });
    }

    if (page.kind === 'tool') {
      const platform = page.tool ? platformByKey(page.tool) : null;
      graph.push({
        '@type': 'SoftwareApplication',
        name: this.applicationName(platform),
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Any',
        url: canonical,
        description: page.description,
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
      });
    }

    const faqs =
      page.faq ??
      (page.kind === 'tool' && page.tool ? platformByKey(page.tool)?.faqs : undefined);

    if (faqs && faqs.length > 0) {
      graph.push({
        '@type': 'FAQPage',
        mainEntity: faqs.map(item => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.a,
          },
        })),
      });
    }

    if (guide) {
      graph.push({
        '@type': 'Article',
        headline: guide.title,
        description: guide.description,
        url: canonical,
        mainEntityOfPage: canonical,
        datePublished: guide.published,
        dateModified: guide.updated,
        articleSection: guide.category,
        inLanguage: 'en',
        image: `${origin}${DEFAULT_IMAGE}`,
        author: { '@id': organizationId },
        publisher: { '@id': organizationId },
      });
    }

    return {
      '@context': 'https://schema.org',
      '@graph': graph,
    };
  }

  private breadcrumbs(origin: string, path: string, page: PageSeo): Array<{ name: string; item: string }> {
    const items = [{ name: 'Home', item: `${origin}/` }];
    if (path.startsWith('/guides/')) {
      items.push({ name: 'Guides', item: `${origin}/guides` });
    } else if (page.kind === 'tool') {
      items.push({ name: 'Tools', item: `${origin}/tools` });
    }
    items.push({ name: page.crumb ?? page.title, item: `${origin}${path}` });
    return items;
  }

  private applicationName(platform: PlatformMeta | null): string {
    if (!platform || platform.key === 'generic') return 'ImportGuard CSV Validator';
    return `${platform.name} CSV Validator`;
  }

  private guideFor(path: string): GuideArticle | undefined {
    if (!path.startsWith('/guides/')) return undefined;
    return guideBySlug(path.slice('/guides/'.length));
  }

  private setJsonLd(data: Record<string, unknown>): void {
    let script = this.document.getElementById('page-jsonld') as HTMLScriptElement | null;
    if (!script) {
      script = this.document.createElement('script');
      script.id = 'page-jsonld';
      script.type = 'application/ld+json';
      this.document.head.appendChild(script);
    }
    script.textContent = JSON.stringify(data);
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
