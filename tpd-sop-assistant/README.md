# Foodhub TPD SOP Assistant

A GitHub Pages frontend with Supabase Edge Functions, a private PDF bucket, versioned SOP records, and vector search. The repository intentionally contains no SOP PDF or extracted SOP text. Upload the approved PDFs from the owner panel after setup.

## Included

- A team access code for Q&A and handbook reading (no personal account sign-in).
- An owner code for draft uploads and publishing.
- Private PDF storage. Edge Functions create short lived PDF links after checking the team code.
- Page level extraction, vector search, answer steps, and citations to Part, version, section, and PDF page.
- Draft then publish updates. Publishing archives the prior version for that part.
- A Tampermonkey widget with the same question and handbook views.

## Supabase setup

1. Review `supabase/migrations/20261228000100_tpd_sop.sql`. It creates three `public` tables, enables `vector`, creates two service role only SQL functions, and creates a private `sop-pdfs` bucket. It does not drop or alter existing tables or Storage policies for other buckets.
2. Link this repository to the new project and apply the migration with the current Supabase CLI:

   ```sh
   supabase link eptmgnorofbdelteorqs
   supabase db push --remote --yes
   ```
3. Set Edge Function secrets. Use strong, different random values for both access codes:

   ```sh
   supabase secrets set SOP_TEAM_CODE='replace-with-a-long-team-code' SOP_OWNER_CODE='replace-with-a-different-owner-code' OPENAI_API_KEY='your-openai-api-key'
   ```

   `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are Supabase Edge Function defaults. Do not put either service key or either access code into GitHub or frontend environment variables. The owner should create and store their codes directly in Supabase secrets; do not paste them into source control.

4. Deploy the three functions:

   ```sh
   supabase functions deploy ask-sop
   supabase functions deploy sop-reader
   supabase functions deploy manage-sop
   ```

   `verify_jwt = false` is set because this version uses the shared team code instead of user sign-in. Each function checks the code before using the server-only key. Keep these functions private to this app by protecting and rotating the code.

5. In Supabase Auth settings, user sign-in is not used by this app. The browser only uses the project URL and publishable key. The project's browser config is already in `.env.example`.

## Frontend and GitHub Pages

1. Copy `.env.example` to `.env` for local preview and fill in the project URL and publishable key.
2. Run `npm install`, then `npm run dev`.
3. Create a **private** GitHub repository and push this directory. The workflow in `.github/workflows/pages.yml` builds and publishes on pushes to `main`.
4. Add repository Actions variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, then enable GitHub Pages with **GitHub Actions** as the source.

Only the publishable key belongs in the frontend build; access codes and the service role key stay in Supabase Edge Function secrets. The SOP PDFs in `data/` are ignored by `.gitignore` and must not be force-added to Git.

## Uploading an SOP update

Open the deployed site, enter the team code, and use **Update the knowledge base**. Enter the document part, new version, effective date, and approved PDF. The browser extracts page text, the owner code authorizes a signed private upload, and Supabase indexes the text as a draft. Review the first pages and then choose **Publish**. That publication becomes active for answers and moves the prior version to archived status.

For the initial setup, upload and publish Part 1 and Part 2 from the provided PDFs. For later updates, upload only the changed part.

## Tampermonkey widget

Edit the two constants near the top of `tampermonkey/tpd-sop-widget.user.js`:

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`

Replace the `@connect YOUR_PROJECT_REF.supabase.co` metadata line with your actual project host, then install the script in Tampermonkey. The widget asks once for the team code, stores it in Tampermonkey extension storage, and can be opened from any page. The access code is not embedded in the userscript.

## Service and data notes

- The SQL schema stores page text and embeddings in Supabase and the PDF in private Storage.
- Embeddings use `text-embedding-3-small` (1536 dimensions); answers default to `gpt-4.1-mini`. Override with `OPENAI_EMBEDDING_MODEL` or `OPENAI_CHAT_MODEL` secrets if required.
- PDF extraction runs in the browser. The indexing function accepts up to 500 pages and 5 MB extracted text. The bucket limit is 25 MB.
- The shared access code does not identify individual staff or provide per-person audit trails. If that becomes necessary, move the same Edge Function checks to company SSO / Supabase Auth.
- The source SOPs are marked confidential. Keep the GitHub repository private. The browser app source and publishable key are public to signed-in page visitors; the data remains behind Edge Function checks and private Storage.
