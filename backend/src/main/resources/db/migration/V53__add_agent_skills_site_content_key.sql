-- V53: the site content key agent_skills (skills for AI agents that the owner shares) joins the key set of both site content
-- tables (V37, V38). Each constraint is replaced in place, as in V48: the tables hold a few rows per key and language (at
-- most 10 revisions of each), so the check of the existing rows is instant and needs no NOT VALID step.
ALTER TABLE site_content DROP CONSTRAINT chk_site_content_key;
ALTER TABLE site_content ADD CONSTRAINT chk_site_content_key CHECK (key IN
    ('site', 'profile', 'about', 'skills', 'now', 'timeline', 'contact', 'blogroll', 'case_studies',
    'agent_skills'));
ALTER TABLE site_content_revision DROP CONSTRAINT chk_site_content_revision_key;
ALTER TABLE site_content_revision ADD CONSTRAINT chk_site_content_revision_key CHECK (key IN
    ('site', 'profile', 'about', 'skills', 'now', 'timeline', 'contact', 'blogroll', 'case_studies',
    'agent_skills'));
