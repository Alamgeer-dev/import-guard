import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink],
  template: `
    <section class="container pagehead pagehead-centered" style="text-align:center;max-width:640px">
      <div class="eyebrow">404</div>
      <h1>That page is not in the import.</h1>
      <p style="margin:0 auto">The link may be old, or the page moved. Start from the validator or the tool directory.</p>
      <div class="hero-actions" style="justify-content:center">
        <a class="btn primary" routerLink="/validator">Open validator</a>
        <a class="btn" routerLink="/tools">All tools</a>
      </div>
    </section>
  `,
  styles: [`
    .pagehead { padding:90px 0 60px; }
    .pagehead h1 { font-size:clamp(32px,4.4vw,50px); line-height:1.08; letter-spacing:-1.8px; margin:14px 0 16px; }
  `]
})
export class NotFoundPage {}
