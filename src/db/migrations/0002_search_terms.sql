-- Vocabulary of every word in the search-ready field. Used for typo tolerance
-- ("hedphones" -> "headphones") and "did you mean". Refreshed after catalog writes.
CREATE MATERIALIZED VIEW IF NOT EXISTS "search_terms" AS
  SELECT word, ndoc FROM ts_stat($$SELECT search_vector FROM public.products WHERE status = 'active'$$)
  WHERE length(word) > 2;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "search_terms_word_uq" ON "search_terms" (word);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "search_terms_trgm_idx" ON "search_terms" USING gin (word gin_trgm_ops);
