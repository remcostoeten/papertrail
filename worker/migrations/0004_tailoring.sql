-- Tailored variants: a draft can point back at the draft it was tailored from, carry a
-- short label for the job it targets, and keep the pasted job description for the
-- keyword check. All three are optional, so existing drafts are unaffected.
ALTER TABLE drafts ADD COLUMN base_id TEXT;
ALTER TABLE drafts ADD COLUMN target TEXT;
ALTER TABLE drafts ADD COLUMN job_text TEXT;
