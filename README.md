![The official website of Sheikh Ibrahim bin Saif Al-Zaabi](.github/readme-hero.png)

<p align="center">
  <a href="https://ebrahimalzaabi.com/">Visit the site</a>
  &nbsp;·&nbsp;
  <a href="https://ebrahimalzaabi-com.pages.dev/">Cloudflare Pages mirror</a>
</p>

This is the official website of Sheikh Ibrahim bin Saif Al-Zaabi (إبراهيم بن سيف الزعابي). It brings his recorded lessons, publications, and answers to religious questions together in a searchable library.

Readers can listen to a series in order, find a fatwa by topic, browse the latest videos and posts, or submit a question to the sheikh. Search works with or without diacritics.

## Philosophy

### Keep the library affordable

The site uses free service tiers to keep the custom domain as its only planned recurring expense. The library also has a Cloudflare Pages address so readers can still reach it if the domain lapses.

### Make it easy to pass on

The content, layouts, and tools live in this repository. Hugo turns the content into static pages, and small Cloudflare Workers handle tasks such as receiving questions. A new maintainer can preview the library locally without access to production accounts.

### Keep ownership with the project

A dedicated project account ties the services together. When maintainers change, the next person can take responsibility for the domain, hosting, media, and email without depending on a previous maintainer's personal accounts.

## Maintaining the site

[AGENTS.md](AGENTS.md) covers local setup, content and search updates, the admin panel, scheduled health checks, and deployment.
