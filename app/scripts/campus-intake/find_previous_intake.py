"""Select a retained read-only intake receipt without trusting other branches."""
import datetime as dt
import json
import os
import re
import sys
import urllib.parse
import urllib.request

ARTIFACT = 'independent-campus-event-review'
DAY = dt.timedelta(days=1)


def instant(value):
    if not isinstance(value, str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z', value):
        raise ValueError('invalid timestamp')
    return dt.datetime.fromisoformat(value.replace('Z', '+00:00'))


def current_time(receipt, now):
    checked = instant(receipt['checkedAt'])
    if (type(receipt['version']) is not int or receipt['version'] != 1 or
            type(receipt['published']) is not int or receipt['published'] != 0 or
            not now - dt.timedelta(hours=6) <= checked <= now):
        raise ValueError('invalid current receipt')
    return checked


def select(runs, artifacts, *, repository_id, branch, run_id, checked, now):
    candidates = []
    for run in runs:
        try:
            ident = run['id']
            created, updated = instant(run['created_at']), instant(run['updated_at'])
            if (type(ident) is not int or ident <= 0 or ident == run_id or
                    run['status'] != 'completed' or run['conclusion'] not in ('success', 'failure') or
                    run['event'] not in ('schedule', 'workflow_dispatch') or run['head_branch'] != branch or
                    run['repository']['id'] != repository_id or run['head_repository']['id'] != repository_id or
                    not re.fullmatch(r'[a-f0-9]{40}', run['head_sha']) or
                    not checked - 7 * DAY <= created <= updated < checked):
                continue
            matching = [a for a in artifacts if a.get('name') == ARTIFACT and
                        (a.get('workflow_run') or {}).get('id') == ident]
            if len(matching) != 1:
                continue
            a = matching[0]
            origin = a['workflow_run']
            if (a['expired'] is not False or type(a['id']) is not int or a['id'] <= 0 or
                    type(a['size_in_bytes']) is not int or not 0 < a['size_in_bytes'] <= 8_000_000 or
                    origin['repository_id'] != repository_id or origin['head_repository_id'] != repository_id or
                    origin['head_branch'] != branch or origin['head_sha'] != run['head_sha'] or
                    not created <= instant(a['created_at']) <= updated or instant(a['expires_at']) <= now):
                continue
            candidates.append((updated, ident))
        except (KeyError, TypeError, ValueError, AttributeError):
            continue
    return max(candidates, default=(None, None))[1]


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def get_json(path, token):
    request = urllib.request.Request('https://api.github.com' + path, headers={
        'Authorization': 'Bearer ' + token, 'Accept': 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'sidequest-intake-review',
    })
    with urllib.request.build_opener(NoRedirect()).open(request, timeout=12) as response:
        data = response.read(2_000_001)
        if len(data) > 2_000_000:
            raise ValueError('oversized response')
        return json.loads(data)


def main():
    now = dt.datetime.now(dt.timezone.utc)
    try:
        with open(sys.argv[1], 'rb') as file:
            data = file.read(4_000_001)
        if len(data) > 4_000_000:
            raise ValueError('oversized receipt')
        checked = current_time(json.loads(data), now)
        repo = os.environ['GITHUB_REPOSITORY']
        if not re.fullmatch(r'[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+', repo):
            raise ValueError('invalid repository')
        branch = os.environ['GITHUB_REF_NAME']
        repository_id = int(os.environ['GITHUB_REPOSITORY_ID'])
        run_id = int(os.environ['GITHUB_RUN_ID'])
        token = os.environ['GITHUB_TOKEN']
        prefix = '/repos/' + repo + '/actions/'
        query = urllib.parse.urlencode({'branch': branch, 'per_page': 30, 'status': 'completed'})
        runs = get_json(prefix + 'workflows/campus-event-intake.yml/runs?' + query, token)['workflow_runs']
        artifacts = get_json(prefix + 'artifacts?' + urllib.parse.urlencode({'name': ARTIFACT, 'per_page': 100}), token)['artifacts']
        found = select(runs, artifacts, repository_id=repository_id, branch=branch, run_id=run_id, checked=checked, now=now)
        print('status=' + ('found' if found else 'baseline-unavailable'))
        if found:
            print('run_id=' + str(found))
    except Exception:
        # Do not expose credentials, provider receipts, or response bodies in CI logs.
        print('status=baseline-lookup-failed')


if __name__ == '__main__':
    main()
