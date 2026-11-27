DROP TABLE IF EXISTS
    resource_offers,
    saved_needs,
    deletion_requests,
    idempotency_keys,
    audit_events,
    notifications,
    portfolio_snapshots,
    portfolio_links,
    portfolio_public_entries,
    portfolios,
    signing_keys,
    log_entry_versions,
    log_entries,
    agreement_version_roles,
    agreement_versions,
    agreements,
    applications,
    need_credit_roles,
    need_skills,
    needs,
    projects,
    files,
    sessions,
    blocked_signins,
    campus_domains,
    user_skills,
    skills,
    users
CASCADE;

DROP FUNCTION IF EXISTS forbid_verified_version_update();
DROP FUNCTION IF EXISTS forbid_audit_change();
DROP SEQUENCE IF EXISTS record_code_seq, agreement_code_seq;
