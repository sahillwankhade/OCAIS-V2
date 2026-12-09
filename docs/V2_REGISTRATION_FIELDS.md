# Approved registration field register — Phase 5C.2

Owner-approved supplement to [MASTER-SPEC-001](./V2_REQUIREMENTS.md). This supersedes the historical field-list gaps, not the remaining product requirements. It does not authorize full onboarding UI or business-profile tables in 5C.2. No additional field, format, requiredness, national identity document or public exposure is approved by inference.

## Super Admin — SA-SPEC-001

- **Mandatory:** full name, official business email, designation, joining date.
- **Conditional:** mobile for approved contact or recovery; restricted alternative recovery contact.
- **Optional:** preferred language and timezone (default Asia/Kolkata).
- **System-managed:** private UUID login identity, organization OCAIS, status, approval reference, created-by identity, creation date, authentication and credential-change history.
- Email is contact, not login. No photo. Controlled dashboard provisioning of additional operators is later; bootstrap and offline recovery remain separately secured.

## Hospital — HOS-SPEC-001

- **Mandatory:** official name, hospital type, ownership type, address line 1, locality, city, district, state, PIN code, country (default India), primary contact number, official email, representative name, designation, phone and email.
- **Conditional:** parent organization, village or taluka, applicable registration number/authority, issue/expiry dates, supporting licence and organization authorization documents, and applicable emergency contact information.
- **Optional:** display name, logo, photos, establishment year, description, website, address line 2, landmark, secondary contact, reception/enquiry contacts, WhatsApp contact number (contact only, not messaging integration), map coordinates.
- **Activation:** each physical branch is a separate tenant. Verify identity, address, contacts, applicable licences and representative authorization. Require at least one approved Administrator role, departments, one eligible Doctor, covered reception duties, schedules and relevant configuration. One verified doctor may perform all three separately authorized roles. Media, maps and devices are not universal requirements. No facilities module.

## Hospital Administrator — HA-SPEC-001

- **Mandatory identity:** full name, official email. **Conditional/optional:** mobile when required, alternate contact, photo, preferred language, theme.
- **Mandatory membership:** hospital, hospital-unique employee ID, designation, employment type, joining date, authorized representative confirmation. **Conditional/optional:** end date, department, shift, primary designation, supporting authorization evidence.
- **System-managed:** identity, membership, role grant, status, approval reference and history.
- Additional appointments and deactivation requests require platform approval. Formal leave and attendance corrections require independent approval.

## Doctor — DOC-SPEC-001

- **Mandatory identity/professional:** full name, professional title, official email, primary specialization, qualifications, professional registration number and registering authority. **Before public publication:** experience and supported consultation languages.
- **Conditional/optional:** mobile, alternate contact, gender, photo, additional specialties, university/institution where applicable, qualification year, registration issue/expiry date, qualification/registration verification documents, biography and additional certifications.
- **Mandatory membership/assignment:** hospital, hospital-unique employee ID, department, designation, engagement type, joining date and approved assignment. Support owner, permanent, visiting, consultant, contract and temporary engagement.
- **Before booking:** approved working days, shift times, duration fallback, effective start date and capacity configuration as applicable. Support multiple daily periods, conditional breaks, effective end dates and cabins where used; prevent incompatible cross-hospital schedules.
- Professional verification before clinical activation. Only approved professional fields may be public, never private contact or verification documents. No consultation-fee field or business use.

## Receptionist — REC-SPEC-001

- **Mandatory:** full name, official email, hospital membership, hospital-unique employee ID, designation, employment type, joining date and approved authorization.
- **Conditional/optional:** mobile, alternate contact, photo, preferred language, theme, department, employment end date, reception counter and shift configuration.
- Configured shifts require applicable working day, start/end times and effective start date; prevent incompatible cross-hospital overlap. Attendance and leave are branch-specific. Cash collection is separately authorized.

## Patient and family — PAT-SPEC-001

- **Mandatory patient:** mobile, full name, age, gender response including Prefer not to say, applicable privacy notice and required acknowledgements.
- **Optional patient:** DOB, email, alternate phone, address, emergency contact, preferred language and patient-reported medical profile. Emergency contact is restricted and is not authentication evidence.
- **Mandatory family:** full name, relationship, age and gender response; family identity is system-managed. **Optional family:** phone, email, blood group, emergency contact and relevant patient-reported medical information.
- DOB, guardianship evidence, identity verification and consent are conditional on the action and applicable requirements. No patient/family photos required. Adult family booking does not confer medical access. Historical ownership requires verified hospital-assisted reconciliation.
