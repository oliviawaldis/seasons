# Seasonal Edit (public site with Claude photo scan)

Anyone with the link can use it. No sign-in. The photo scan runs through a small
server function (`api/scan.js`) that holds YOUR Anthropic API key, so the key is
never visible in the page.

## Set up (about 10 minutes, all in a web browser)

1. Get an API key
   - Go to console.anthropic.com and sign in or create an account.
   - Add a few dollars of credit under Billing. This is separate from a Claude.ai subscription.
   - Set a monthly spend limit under Limits so a public link cannot run up a bill.
   - Create a key under API keys and copy it.

2. Put the files on GitHub
   - Create a new repository at github.com (private is fine).
   - Upload everything in this folder: `api`, `public`, `package.json`.

3. Deploy on Vercel (free plan works)
   - Go to vercel.com, sign in with GitHub, choose Add New > Project, and import the repository.
   - Framework Preset: Other. Leave build settings empty.
   - Open Environment Variables and add `ANTHROPIC_API_KEY` with your key.
   - Click Deploy.

4. Your link is `https://<project-name>.vercel.app`. Send it to anyone.

5. On an iPhone: open the link in Safari, tap Share, then Add to Home Screen.

## Optional settings (Vercel > Settings > Environment Variables)

- `SCAN_LIMIT`  scans allowed per visitor per hour. Default 30.
- `CLAUDE_MODEL`  model used for scans. Default `claude-sonnet-5-5`.

## Notes

- The photo is shrunk on the phone, sent to `/api/scan`, then to Anthropic. The site stores nothing.
- The per-visitor limit is best effort. Your Anthropic spend limit is the real safety net.
- If the key is missing or wrong, the scan tab shows a message and "Check a shade" still works.
