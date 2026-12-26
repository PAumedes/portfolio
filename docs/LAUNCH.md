# Launching the site

Do these once, in this order. Names of buttons in the dashboards may differ a little from the
ones here. Your mail is not touched: the launch adds the four addresses of the site and no other
DNS record.

Merging does not launch anything. Until step 5, a merge to `main` runs the checks and says
"Not launched yet".

## 1. Turn on R2, the photo store

Cloudflare dashboard, Storage & databases, R2, Overview, and finish the checkout. It may ask for a
card. Do not create a bucket yourself: the launch does.

## 2. Turn on the login (Cloudflare Access)

1. Dashboard, Zero Trust. The first time, choose a team name (for example your surname; it becomes
   `<team>.cloudflareaccess.com`) and the Free plan. It asks for a payment method even for Free,
   and does not charge it.
2. Integrations, Identity providers, Add new identity provider, One-time PIN. You will sign in
   with a code sent to your email.
3. Access controls, Applications, Create new application, Self-hosted and private.
4. Add public hostname twice: domain `patricioaumedes.ar` with path `admin`, and the same domain
   with path `admin/*`. Leave the subdomain empty. **Never leave the path empty**: the whole site
   would ask for a login.
5. Policy: action Allow, include Emails, and your own address only.
6. Identity providers: only One-time PIN. Session duration: 1 week is comfortable on your own
   devices.
7. Create. Open the application again, Additional settings, AUD tag: copy it (64 letters and
   numbers).

## 3. Make the token GitHub deploys with

1. Dashboard, Manage account, Account API tokens, Create token.
2. Under Permission policies choose **Edit Cloudflare Workers**. Then make sure the list also has:
   - for your account: Workers Scripts Edit, D1 Edit, Workers R2 Storage Edit, Account Settings
     Read;
   - for the zones `patricioaumedes.ar` and `patricioaumedes.com.ar`: Workers Routes Edit, Zone
     Read.

   The template can lack D1 and R2: add them.

3. Limit it to your account and those two zones. Remove what is not in the list. Create it and
   copy it once.
4. Your account id is on the Workers & Pages overview, on the right side (or in the dashboard
   address, after `dash.cloudflare.com/`).

## 4. Save four secrets in GitHub

Repository, Settings, Secrets and variables, Actions, New repository secret. Direct link:
<https://github.com/PAumedes/portfolio/settings/secrets/actions>

| Name                    | Value                                                     |
| ----------------------- | --------------------------------------------------------- |
| `CLOUDFLARE_API_TOKEN`  | The token of step 3                                       |
| `CLOUDFLARE_ACCOUNT_ID` | Your account id                                           |
| `ACCESS_TEAM_DOMAIN`    | `https://<team>.cloudflareaccess.com`, no slash at the end |
| `ACCESS_AUD`            | The AUD tag of step 2                                     |

Never put them in a chat, an email or a file.

## 5. Launch

Repository, Actions, **Deploy** (on the left), Run workflow. Keep the branch `main`, tick **First
launch: create the database and the photo store**, and press Run workflow.

It runs the checks, then creates the database and the photo store, puts the site on
`patricioaumedes.ar`, `www.patricioaumedes.ar`, `patricioaumedes.com.ar` and
`www.patricioaumedes.com.ar`, and looks at it. The first time, the certificates can take some
minutes; it waits up to ten. Green means the site is up.

If it is red, open the run: the message at the top says what to do. Running it again with the box
ticked is safe: it goes on from where it stopped and replaces nothing.

- **"... has a DNS record already"**: something else answers on that name. Nothing was changed.
  Look at the record under DNS in the dashboard, and delete it only if you know what it was for.
  Never delete an MX or TXT record: those are your mail.
- **A warning about the login**: `ACCESS_TEAM_DOMAIN` or `ACCESS_AUD` is missing or wrong. The
  site is up and the admin is closed to everyone. Fix the secret and run the workflow again.
- **"Smoke test"**: the site is deployed but something does not answer as it should. A certificate
  that is late passes by itself: run the workflow again after a while.
- **A message about a `workers.dev` subdomain**: open Workers & Pages in the dashboard once, which
  gives your account one, and run again.

Your own computer or phone may remember for up to half an hour that the site did not exist.

## 6. Sign in

Open <https://patricioaumedes.ar/admin>, give your address, and type the code that arrives by
email. [ADMIN.md](ADMIN.md) says how to add a series. Add your about text, email and Instagram
under Texts.

## 7. Check

- `patricioaumedes.ar` shows the site, and `patricioaumedes.com.ar` and both `www` addresses end
  up there.
- In a private window, `/admin` asks you to sign in.
- Publish a series and send its link to yourself on WhatsApp: it shows the opening photo on its
  paper. An app keeps what it showed the first time for a link.
- Look at it on your phone.

## From then on

Every merge to `main` deploys by itself, after the checks pass. It never creates a database or a
photo store: if one is gone, the run stops and says so.

## Going back

- **Fast:** dashboard, Workers & Pages, `patricioaumedes-portfolio`, Deployments, choose the version that worked,
  Rollback. The next merge deploys again, so also undo the change on GitHub.
- **Undo the change:** open the merged pull request, press Revert, and merge the pull request it
  opens. It deploys like any other.

Neither goes back in the database. Cloudflare keeps the database as it was at any moment of the
last 7 days (D1 Time Travel); restore it only with help, as what was saved since is lost. A photo
deleted in the admin cannot be brought back.

## What it costs

Nothing while the site stays within the free limits. They were these when this was written:

| What                 | Free                                  | Past it                                        |
| -------------------- | ------------------------------------- | ---------------------------------------------- |
| Visits (Workers)     | 100,000 pages and photos a day        | Errors until the next day; no charge           |
| Database (D1)        | 5 million rows read a day, 5 GB       | Errors until the next day; no charge           |
| New sizes (Images)   | 5,000 a month, about 1,000 new photos | New photos and share images wait; no charge    |
| Photos stored (R2)   | 10 GB, about 500 photos               | About 2 US cents per GB a month, on the card   |
| Login (Zero Trust)   | Up to 50 people                       | Not a concern                                  |

R2 also gives 1 million writes and 10 million reads a month free, and never charges for downloads.
The free limits are shared with anything else on your account. The domains are paid where you
registered them, as before.
