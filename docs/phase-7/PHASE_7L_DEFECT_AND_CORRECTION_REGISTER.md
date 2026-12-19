# Phase 7L defect and correction register

| Defect | Evidence | Correction | Verification status |
|---|---|---|---|
| Patient can retain the previous doctor's actionable quote during a change of booking URL | BookingScreen mounted with the page name as its key while its reservation handler used the current URL's hospital and doctor. Quote state persisted across a same-page change. | Key booking state by page and query. The signed onboarding journey holds the replacement quote in flight and requires the old reservation button to disappear. | Application and test committed in 1b78bb9. Signed verification pending. |
| Local onboarding tests selected the default port while the isolated fixture used another port | Four onboarding cases failed the fixture guard. Other cases in the same seven-file run passed (89/93). | Resolve the API and SQL container for the same approved local rehearsal fixture. Preserve the hosted CI default and existing assertions. | Correction in 016293a. A complete repeat of the affected sequence is required. |
