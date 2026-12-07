# Google Calendar configuration

The final hosted release supports read-only Google Calendar free/busy import. The [live import and account persistence evidence](https://github.com/haiiroWednesday/SideQuest-CSCI187/pull/254) is recorded in [release verification](FINAL_RELEASE_VERIFICATION.md).

## Configure another authorized environment

Use the team's approved Google OAuth web client, or create a separate authorized test client. Enable Google Calendar API and register the exact callback for the environment (`/api/google/calendar/callback`). In OAuth Testing mode, the Google account must be permitted by the configured audience. SCU email sign-in and Google consent are separate.

| Server variable | Purpose |
| --- | --- |
| `SIDEQUEST_GOOGLE_CALENDAR_ENABLED=true` | Enable Calendar |
| `GOOGLE_OAUTH_CLIENT_ID` | OAuth web client ID |
| `GOOGLE_OAUTH_CLIENT_SECRET` | OAuth web client secret |
| `GOOGLE_OAUTH_REDIRECT_URI` | Registered exact callback URL |
| `SIDEQUEST_TOKEN_KEY` | Base64-encoded 32-byte encryption key |

Keep credentials in the protected server environment or ignored local file. Use the approved account and active-session schema from [SCHEMA_AS_DEPLOYED.md](../supabase/SCHEMA_AS_DEPLOYED.md). The calendar busy refresh RPC stores the selected week's windows atomically. Do not apply new proposals to the team database without its owner's approval.

## Using the integration

Open My Schedule, edit busy times, connect Google Calendar and import the displayed week. Google consent opens in a separate tab; return to the original SideQuest tab to check the connection. Only free/busy intervals are imported. Signed-in students' imported windows persist in Supabase; OAuth authorization is held in server memory and may require reconnection after a restart.

A successful empty import clears only the account's imported windows for that week. Manual busy times remain. Disconnecting and local removal do not edit the original calendar. Direct OAuth writing of events, Google Routes and Places are outside the enabled release; campus walking routes use the bundled path graph and Google Maps handoff.

If Google returns an access-denied error, check the selected account, authorized test-user list and workspace policy with the feature owner. Do not broaden scopes or bypass consent.
