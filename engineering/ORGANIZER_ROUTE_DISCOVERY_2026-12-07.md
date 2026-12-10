# Organization-first source discovery, December 7, 2026

Separate research lane from #297 and existing freshness/realtime PRs. Run `node --test app/scripts/discover-organizer-routes.test.mjs`, then `node app/scripts/discover-organizer-routes.mjs` on a network-capable runner. No publication, login, subscriber enrollment, personal mailbox or database writes.

## Predecessents and design choices

- [Community Calendar curator guide](https://github.com/judell/community-calendar/blob/main/docs/curator-guide.md): platform discovery, topic searches, upstream organizer routes, public structured-data fallbacks, health reporting. Apply the principle to every SCU organization rather than every feed.
- [BroncosGo](https://scholarcommons.scu.edu/cseng_senior/352/): newsletters with AI extraction and human verification. Use organizer-authorized distribution or public archives.
- [Agora](https://github.com/TheAdityaKedia/agora): emailed event leads and resolution of public registration links. For SideQuest use a review queue, not automatic untrusted publication.
- [CalEvents](https://cal-events.com/about.html): public university and independent calendar aggregation.
- [CampusPulse](https://github.com/CampusPulse/event-data-ingest): separate event ingestion from consumer applications.
- [Wat2Do](https://ucalgary.wat2do.io/about): poster/social promotion as source coverage; use organizer-submitted or permitted public material rather than circumvent access restrictions.

## Concrete alternative routes

MCC: [club directory](https://www.mccscu.com/cultural-clubs) lists 16 individual club pages. [VSA](https://www.mccscu.com/cultural-clubs/vsa) links Mailchimp signup, Linktree and meeting information. [VSA Linktree](https://linktr.ee/scuvsa) has RSVP/sign-up forms. Do not infer occurrences from generic meeting hours or inspect participant responses. SWE: [Linktree](https://linktr.ee/scuswe) links newsletter, calendar and website; public ICS 404 is not proof the club has no events. Probe publisher's public archive, website sitemap and approved export. Mailchimp [public archive documentation](https://mailchimp.com/help/about-email-campaign-archives-and-pages/) permits publisher-shared campaign pages; if archive is hidden, stop and seek subscription/permission.

[Graduate Marketing Club](https://luma.com/scugmc) was found by following the organizer of [an October event](https://luma.com/m8mlwquh). [Luma supports public calendar subscriptions](https://help.luma.com/p/ical-syncing). [AI Collaborate and ACM](https://luma.com/ogfcovu2) cohosted Hack-A-Stack; [n8n](https://luma.com/n8n-j2jq) advertised a separate AIC workshop. These historical events are discovery evidence, never upcoming listings.

## Proposed source graph

Organizer -> publishing channel -> event listing -> occurrence -> canonical event. Record link discovery evidence, status, last success, date coverage, owner, source authority and confirmed audience. A broken route should trigger discovery of alternatives rather than mark the organizer absent. Track healthy-empty separately from blocked/stale. Follow public co-host, ticketing, newsletter, venue, university and registration links; bound requests and do not read private group channels. Compare event records with known public evidence. A low-friction organizer forwarding address or submission route can cover the long tail; authentication/moderation, correction and withdrawal handling required before deployment.

The workflow probes alternate routes; it does not yet extract or publish events. The result is an audit artifact, not production coverage. The exact observed calendar identifier must match the intended organizer before enabling a source.


See [Luma and newsletter architecture decision proposal](LUMA_NEWSLETTER_INTAKE_PROPOSAL.md). This update adds public city/organizer subscription discovery probes and campus-only candidate URLs; it does not add any production adapter or mail connection.
