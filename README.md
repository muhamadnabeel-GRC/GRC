# ResilAIence

Integrated risk, business continuity and information security with AI support: enterprise risk (ISO 31000:2018), information security (ISO/IEC 27001:2022) and business continuity (ISO 22301:2019, NCEMA 7000:2021) in one place, with each risk linked across all three.

## AI features

Policies & Procedures review and drafting, risk-statement drafting, the assistant panel and the board narrative call the Claude API from server routes under `src/app/api/ai`. The browser never sees the key.

To switch them on, add an environment variable named `ANTHROPIC_API_KEY` in the hosting project's settings (Vercel: Project → Settings → Environment Variables) and redeploy. Without it the app still runs: the Policies & Procedures review falls back to a basic keyword scan and policy drafting starts from a template to fill in, both clearly labelled, and the other AI buttons say that the service is not connected.

Never commit the key to the repository.

## Checks

```bash
npm test
```

```bash
npm run build
```

---

This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
