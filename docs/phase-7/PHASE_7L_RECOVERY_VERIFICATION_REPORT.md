# Phase 7L recovery verification

The clean starting branch codex/phase-7-business-features and draft PR #5 both pointed to 21e74f2428967d0bedeadd7355e0c1bbabb0c7f9. GitHub run 50524596273 passed all six jobs on that commit.

| Backup in D:/OCAIS-Backups | SHA-256 | Verification |
|---|---|---|
| phase-7L-start-21e74f2.bundle | 4F52CCF6B21DCCD8F88CFE0C28FF0E5FDCC06B196DCCA62A68037F18967C68F7 | git bundle verify reported complete history and list-heads matched the starting commit |
| phase-7L-start-21e74f2.dump | 8147FCB0C24CEB18F9BD9C8F8FCC2AE6A10437131B6FA0850083916953FEDA7A | Archive copied back from D: and restored with pg_restore --single-transaction --exit-on-error to phase7l_restore_21e74f2, a separate template0 database on the local development server |

| Source and restored relation | Matching rows | Matching digest of sorted row hashes |
|---|---:|---|
| public.appointments | 17 | 0821b5caec43c69460a605d9f9cabf8f |
| ocais_private.consultations | 2 | 8f89eb69b45e32ebdc512ccce0738545 |
| ocais_private.finance_journals | 4 | bc06a955d4372be8475d70e8bf37fa5c |
| ocais_private.notification_events | 4 | 7f301d55c59056100d581d770b7fea7ac |
| ocais_private.report_exports | 4 | c3f71e9a24d8fdc75291f64759282ed4 |
| supabase_migrations.schema_migrations | 49 | ee9100cedf3ebf4624b0c2ebf79d361f |

Digest input was the concatenation of sorted MD5 hashes of each row rendered as JSONB text. The development source remained online. Full schema-only dumps, including privileges and owners, were compared using a fixed pg_dump restriction key. PostgreSQL flattened nested AND expressions in the restored platform_nominees_official_email_check and staff_schedule_periods_weekdays_check constraints. Direct catalog inspection confirmed the same ordered predicates. No other statement differences appeared in the line comparison. Final candidate recovery remains pending.

Local Phase 7L development and local commits are authorized. Remaining included GitHub Actions allowance and billing-period end date are UNVERIFIED. Hosted CI authorization is NOT GRANTED. Additional expenditure authorization is ₹0.

## Additive migration 50 populated upgrade

The new migration 20261220110000_display_operational_break_projection.sql updates only the existing leased Display projection function. The demonstrated gap was the absence of current scoped break and call/recall announcement state in the released anonymous queue model. It introduces no tables or record mutations.

The separate 49-migration rehearsal stack was upgraded with Supabase CLI. Its migration inventory became 50, and the existing appointment digests were unchanged. A clone of the previously restored baseline (phase7l_upgrade50_21e74f2) independently executed the final SQL. All five representative record counts and digests matched the original restored baseline above, including 17 appointments, two consultations, four journals, four notification events and four exports. Function execute access remained anon=false, authenticated=false, service_role=true. The original source and restored baseline were preserved. Logs and aggregate digests are in D:/OCAIS-Backups/phase7l-rehearsal-cd91fe5 and D:/OCAIS-Backups/phase7l-migration50-restored-records.txt.

Fresh installation and complete regression verification of migration 50 remain pending. Historical migrations 1–49 are byte-identical to the accepted starting commit.

## Completed migration 50 and final application recovery

The clean f98b231 rehearsal freshly applied 50 migrations and passed generated-type parity, full integration and authority tests. The populated development rehearsal database was dumped and restored independently as phase7l_final_restore_f98b231. Matching record counts: 125 appointments, 12 consultations, 41 financial journals, 68 notification events, seven report exports and 50 migration rows. The archive SHA-256 is 5E20E6A50396FD37FDF4D8D73671CC2B30FF4B7C487195FBD56CF8CC187754EF. The source bundle verified complete history at f98b231. Both are in D:/OCAIS-Backups/phase7l-rehearsal-cd91fe5/candidate-f98b231 along with the matching record hashes. The original restored 49-migration baseline and populated upgrade clone remain intact.
