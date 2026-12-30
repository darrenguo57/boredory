export interface StaticPage {
  title: string;
  description: string;
  heading: string;
  intro: string;
  updated: string;
  body: string;
}

const UPDATED = '2026-12-26';

export const pages: Record<'about' | 'privacy' | 'terms' | 'contact', StaticPage> = {
  about: {
    title: 'About Boredory',
    description: 'Boredory makes free, original browser games for bored moments — satisfying sims, fidget toys, classic remakes and more. No downloads, no accounts.',
    heading: 'About Boredory',
    intro: 'We make tiny, satisfying browser games for the moments in between.',
    updated: UPDATED,
    body: `## Why Boredory exists

Everyone knows the feeling: you are waiting for a call, a build, a bus, or a meeting to start, and you reach for your phone. Most of the time you end up scrolling something that leaves you more tired than before. Boredory is the opposite — a small library of hand-made browser games you can open, play for two minutes, and close feeling a little better.

Every game on the site is free, original and runs entirely in your browser. Nothing to download, nothing to install, no account to create.

## What we make

- **Satisfying sims** — power washing a muddy car, slicing soap, carving kinetic sand.
- **Fidget & tap toys** — bubble wrap, pop-it boards, fidget spinners, slime.
- **Calm & zen** — breathing timers, ripple ponds, koi ponds, lava lamps.
- **Physics toys** — Newton's cradles, bouncy balls, domino chains, falling sand.
- **Classic remakes** — the golden era of Flash games, rebuilt from scratch with modern code.
- **Roguelites & idle** — short runs with random upgrades and one more try.
- **Puzzle & seek** — hidden objects, spot-the-difference, 2048, jigsaws and memory.

## How the games are built

All games are original works written in TypeScript and drawn on HTML5 Canvas. Graphics are generated in code, sound is synthesised in the browser, and each game is tuned to load quickly, run at 60 frames per second and be playable on both desktop and mobile. We do not use third-party game engines or copy assets from existing games.

## How we make money

Boredory is free to play. We cover the running costs with display advertising and affiliate links to real-life versions of the things you play with (for example a fidget spinner or a kinetic sand set). If you buy through one of those links, the seller may pay us a small commission at no extra cost to you.

## Get in touch

Found a bug, have an idea for a game, or want to work with us? Visit the [contact page](/contact/) or email us — we read everything.`,
  },
  privacy: {
    title: 'Privacy Policy',
    description: 'How Boredory handles data: no accounts, no personal profiles, local-only game scores, Google AdSense advertising cookies and privacy choices.',
    heading: 'Privacy Policy',
    intro: 'The short version: we do not ask who you are, we do not run accounts, and your game scores never leave your browser.',
    updated: UPDATED,
    body: `## Who we are

Boredory ("we", "us") operates this website, which offers free browser games and articles. This policy explains what information is collected when you visit and how it is used.

## What we collect

- **Game progress and settings.** Best scores, sound preferences and similar data are stored in your browser's local storage. They stay on your device and are not sent to us.
- **Aggregate analytics.** We use privacy-friendly, cookie-less traffic analytics (Cloudflare Web Analytics) to count page views and understand which games are popular. It does not build a profile of you and does not use cookies.
- **Advertising.** We work with Google AdSense to show ads. Google and its partners may use cookies and similar technologies to show ads based on your prior visits to this or other websites.
- **Server logs.** Like any website, our hosting provider (Cloudflare) processes technical data such as IP address, browser type and requested pages to deliver the site and protect it from abuse.

We do not run user accounts, comments or newsletters, and we never ask for your name, address or payment details.

## Cookies and advertising

Google uses cookies to serve ads on this site. Google's use of advertising cookies enables it and its partners to serve ads based on your visits to this site and other sites on the internet.

- You can opt out of personalised advertising by visiting [Google Ads Settings](https://adssettings.google.com/).
- You can learn about third-party vendors and cookies at [Google's Advertising Policies](https://policies.google.com/technologies/ads).
- Visitors in the European Economic Area, the United Kingdom and Switzerland are shown a consent message from Google's certified consent management platform before personalised ads are used, and can change their choice at any time through the link on the site.

## Affiliate links

Some links to products (for example in our [shop picks](/shop/) or on game pages) are affiliate links. If you click one, the merchant or affiliate network may set a cookie to attribute the visit so we can earn a commission. The price you pay does not change. We do not share any personal information with merchants — the link only passes a campaign identifier.

## Your rights

Depending on where you live (for example under the GDPR or the CCPA/CPRA) you may have the right to access, delete or restrict the processing of personal data about you, and to opt out of the sale or sharing of personal information. Because we do not maintain user accounts or profiles, we typically hold no personal data that can be linked to you. For requests about advertising data, please use the Google links above. You can also contact us and we will help where we can.

## Children

Boredory is a general-audience site and is not directed at children under 13. We do not knowingly collect personal information from children. If you believe a child has sent us personal information, contact us and we will delete it.

## Changes

We may update this policy from time to time. The "Last updated" date at the top shows when it changed.

## Contact

Questions about privacy? Email us or use the [contact page](/contact/).`,
  },
  terms: {
    title: 'Terms of Use',
    description: 'Terms for using Boredory: free play, acceptable use, intellectual property, third-party links, disclaimers and limitation of liability.',
    heading: 'Terms of Use',
    intro: 'Play, enjoy, share the links. Here are the rules in plain English.',
    updated: UPDATED,
    body: `## Acceptance

By using Boredory you agree to these terms. If you do not agree, please do not use the site.

## The games and content

Boredory games, artwork, sound, text and code are original works owned by Boredory and protected by copyright. You may play them for personal, non-commercial entertainment and share links to the site. You may not copy, scrape, re-host, resell or create derivative products from our games or content without written permission.

## Acceptable use

You agree not to:

- attempt to disrupt or overload the site;
- use automated tools to extract content or inflate traffic;
- misuse our advertising or affiliate links (for example click fraud);
- use the site in any way that is unlawful or infringes the rights of others.

## Third-party links and advertising

Boredory shows advertisements and links to third-party shops (including affiliate links). We are not the seller of those products and do not control their websites, prices, shipping or returns. Any purchase is a contract between you and the seller. See our [privacy policy](/privacy/) for how advertising cookies work.

## No medical advice

Our articles and games are provided for general entertainment and relaxation. They are not medical, psychological or therapeutic advice. If you feel unwell or are in crisis, contact a qualified professional or local emergency services.

## Disclaimer

The site is provided "as is" and "as available" without warranties of any kind. We do not guarantee that the site will be error-free, uninterrupted or that any game will meet your expectations.

## Limitation of liability

To the fullest extent permitted by law, Boredory is not liable for any indirect, incidental or consequential damages arising from your use of the site, including lost profits or data.

## Changes

We may update these terms at any time. Continued use of the site after changes means you accept the updated terms.

## Contact

Questions about these terms? Reach out through the [contact page](/contact/).`,
  },
  contact: {
    title: 'Contact',
    description: 'Get in touch with Boredory — report a bug, suggest a game, ask about partnerships or advertising.',
    heading: 'Contact',
    intro: 'Bugs, ideas, partnerships or just a hello — we read everything.',
    updated: UPDATED,
    body: `## Email

The best way to reach us is email: **hello@boredory.com**

- **Bug reports** — tell us the game name and what happened. A screenshot helps a lot.
- **Game ideas** — describe the toy or classic game you want to see on Boredory.
- **Partnerships & advertising** — see the [partners page](/partners/) for details, then email us with your product links.
- **Privacy requests** — write "Privacy" in the subject line.

We usually reply within two business days.`,
  },
};
