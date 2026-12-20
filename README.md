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

Open [the admin panel](http://localhost:3000/en/admin/) to manage the catalog, stock, orders, and register. Under **Settings**, choose IQD or USD for the store. USD requires the dinars-per-dollar rate the shop uses. The app converts displayed amounts and entries using that rate and keeps stored amounts in IQD.

The same page controls storefront swatches and photos, optional colorway names, and the used and outlet choices in the product form.

`pnpm build` creates the static export in `out/`. Catalog edits, settings, orders, stock, and register history are saved in the current browser. A shared production store requires server-side storage, verified sign-in, and admin authorization so staff and shoppers can use the same inventory and orders across devices.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

Google sign-in requires `NEXT_PUBLIC_GOOGLE_CLIENT_ID` in the Vercel project's
Production environment. Use the public OAuth **Web application client ID** from
Google Cloud, not a client secret. The key must include `NEXT_PUBLIC_`;
`GOOGLE_CLIENT_ID` alone will not configure the browser login.

Add the deployed site's origin to the client's **Authorized JavaScript origins**
in Google Cloud. For local development, copy `.env.example` to `.env.local`, fill
in the same client ID, and authorize `http://localhost:3000` (or your local port).

After changing this variable in Vercel, redeploy the site. This project exports
static files, so the value is embedded during `next build`. Preview deployments
need the variable in the Preview environment and their own authorized origins.

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
