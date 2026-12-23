export type Post = {
  slug: string
  title: string
  /** Meta description, ~150 characters. */
  description: string
  /** The search this post is written for. Not shown on the page. */
  keyword: string
  /** ISO date, YYYY-MM-DD. */
  date: string
  /** Body in a small markdown subset: ## and ### headings, paragraphs, "- " and "1. " lists, **bold**, [links](url), and a line reading [[cta]] for the signup box. */
  body: string
}
