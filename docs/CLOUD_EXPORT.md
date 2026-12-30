# Cloud export (Remotion Lambda), Part 12

Videos are made on Amazon (AWS Lambda) instead of your laptop.
Region: us-east-1. Run every command below from the `web` folder.

## One-time setup
1. `npm install`
2. AWS console > IAM > Policies > Create policy > JSON. Paste the output of `npx remotion lambda policies role`. Name it exactly `remotion-lambda-policy`.
3. IAM > Roles > Create role > use case "Lambda". Attach `remotion-lambda-policy`. Name it exactly `remotion-lambda-role`.
4. IAM > Users > Create user `remotion-user` (console access OFF).
5. On that user: Security credentials > Create access key > "Application running on an AWS compute service". Put the two values in `.env.local` (never in chat):
   - `REMOTION_AWS_ACCESS_KEY_ID=`
   - `REMOTION_AWS_SECRET_ACCESS_KEY=`
6. On that user: Add permissions > Create inline policy > JSON. Paste the output of `npx remotion lambda policies user`. Name it `remotion-user-policy`.
7. Check: `npx remotion lambda policies validate --env-file=.env.local`
8. Deploy the render function: `npx remotion lambda functions deploy --env-file=.env.local`
9. Deploy the video engine: `npm run lambda:site` (prints a Serve URL). Add it to `.env.local` as `REMOTION_SERVE_URL=`.
10. Check limits: `npx remotion lambda quotas --env-file=.env.local` (new accounts can start with a low concurrency limit; ask AWS for more if needed).
11. In Supabase run `supabase/migrations/008_cloud_render.sql`.
12. Add the same three variables (REMOTION_AWS_ACCESS_KEY_ID, REMOTION_AWS_SECRET_ACCESS_KEY, REMOTION_SERVE_URL) in Vercel > Settings > Environment Variables, then redeploy.
13. AWS > Billing > Budgets: create a monthly cost budget (for example $20) with an email alert.

## Every time you change the video look
After changing anything in `src/remotion` or `public/music`, run `npm run lambda:site` again (same site name, so the URL stays the same).

## After upgrading Remotion
All remotion packages must have the same exact version. Redeploy the function (step 8) and the site (step 9).

## Optional settings
- `REMOTION_AWS_REGION` (default us-east-1)
- `REMOTION_FUNCTION_NAME` (default: found automatically)

## Notes
- Exports made by people who have never paid carry a small "Made with Imanovera" mark.
- Finished videos stay in your Amazon storage. Later, add an S3 lifecycle rule to delete old ones.
