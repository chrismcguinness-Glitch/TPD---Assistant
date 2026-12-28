# Foodhub TPD SOP Assistant

A Vercel-hosted PWA and matching Tampermonkey widget backed by Supabase. The app stores approved PDFs and extracted page text in Supabase, and uses PostgreSQL full-text search. It does not call a paid AI or embedding API.

## Included

- Team access code for Q&A and handbook reading (no personal account sign-in).
- Owner code for draft uploads and publishing.
- Private PDF storage in Supabase Storage.
- Browser-side PDF text extraction, Supabase indexing, and citations to part, version, section, and PDF page.
- Draft then publish updates. Publishing archives the prior version for that part.
- A Tampermonkey widget using the same Supabase project and published SOP versions.
- Touch2Success branding and installable PWA assets.

## Supabase setup

1. Apply the SQL migrations in `supabase/migrations/` to the project. Migration `20261228000200_free_text_sop_search.sql` enables built-in Postgres full-text search and makes the old vector column optional. No embedding API is used.
2. Set Edge Function secrets. Use strong, different random values for both access codes:

   ```sh
   supabase secrets set SOP_TEAM_CODE='replace-with-a-long-team-code' SOP_OWNER_CODE='replace-with-a-different-owner-code'
   ```

   Supabase provides the server URL and service role credential to Edge Functions. Do not put either server credential or either access code in GitHub or frontend environment variables.
3. Deploy `ask-sop`, `sop-reader`, and `manage-sop` with `verify_jwt = false`; each function checks the shared team or owner code before using its server credential.
4. The browser uses only the project URL and publishable key in `.env.example`.

## Frontend and Vercel

The project URL and publishable key are public browser configuration and already have safe defaults in `src/main.js`. Vercel can override them as `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Connect the GitHub repository to Vercel with `tpd-sop-assistant` as the Root Directory. The web app and userscript use the same Supabase project, so publications are shared across both.

## Uploading an SOP

Open the deployed site, enter the team code, then choose **Owner** in the footer and enter the owner code. Select the SOP part, version, effective date, and approved PDF. The browser extracts selectable text from each page, then uploads the original PDF to private Supabase Storage and sends the extracted text to Supabase. After indexing finishes, the backend publishes it automatically, archives the prior version, and the handbook reloads from Supabase on refresh.

PDFs must be 25 MB or smaller and contain selectable text. A scanned PDF made of page images needs OCR before upload. Search uses matching words and phrases from the SOP; it returns source passages with page references instead of generated paraphrases.

## Tampermonkey widget

Install `tampermonkey/tpd-sop-widget.user.js` in Tampermonkey. It asks once for the team code and stores it in Tampermonkey extension storage. It can open on any page and uses the same published SOP library as the website.

## Learning and updates

The app does not learn from chat history or change approved guidance automatically. When an SOP changes, an owner uploads and reviews a new version. Future feedback can help the owner identify missing topics, but should not become official guidance until reviewed and published.

## Data notes

- Supabase stores the original PDF privately, page text, and searchable passages.
- Search uses PostgreSQL `tsvector`, `websearch_to_tsquery`, and a GIN index. No OpenAI key, paid embedding, or paid answer-generation service is needed.
- The shared access code does not identify individual staff or provide per-person audit trails.
- Keep the GitHub repository private. SOP PDFs must not be committed to the repository.


## Feedback and read aloud

Team ratings are stored in the private `public.sop_feedback` table with the question, short summary, cited pages, and timestamp. No staff identity is collected. Owners can review the records in Supabase Studio; the table is not exposed to team clients. Read aloud uses the browser built-in speech feature and has separate Speak, Pause/Resume, and Stop controls for the summary and passage.
