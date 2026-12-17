import copy
import unittest
from find_previous_intake import ARTIFACT, current_time, instant, select


class BaselineTest(unittest.TestCase):
    def setUp(self):
        self.now = instant('2026-12-15T12:00:00Z')
        self.args = dict(repository_id=12, branch='master', run_id=99, checked=self.now, now=self.now)
        self.run = dict(id=1, status='completed', conclusion='success', event='schedule', head_branch='master',
                        repository={'id': 12}, head_repository={'id': 12}, head_sha='a'*40,
                        created_at='2026-12-15T06:00:00Z', updated_at='2026-12-15T06:10:00Z')
        self.artifact = dict(id=44, name=ARTIFACT, expired=False, size_in_bytes=1200,
                             created_at='2026-12-15T06:09:00Z', expires_at='2026-12-22T06:09:00Z',
                             workflow_run=dict(id=1, repository_id=12, head_repository_id=12,
                                               head_branch='master', head_sha='a'*40))

    def test_select_latest_valid(self):
        newer = dict(self.run, id=2, updated_at='2026-12-15T06:12:00Z', conclusion='failure')
        artifact = copy.deepcopy(self.artifact)
        artifact['workflow_run']['id'] = 2
        self.assertEqual(select([newer, self.run], [self.artifact, artifact], **self.args), 2)
        self.assertEqual(select([newer, self.run], [self.artifact], **self.args), 1)

    def test_reject_untrusted_runs(self):
        for changes in [dict(head_branch='feature'), dict(event='pull_request'), dict(id=99),
                        dict(head_repository={'id': 13}), dict(status='in_progress'),
                        dict(conclusion='cancelled'), dict(updated_at='2026-12-15T12:00:01Z'),
                        dict(created_at='2026-12-01T00:00:00Z')]:
            with self.subTest(changes=changes):
                self.assertIsNone(select([dict(self.run, **changes)], [self.artifact], **self.args))

    def test_reject_untrusted_artifacts(self):
        for changes in [dict(expired=True), dict(size_in_bytes=8_000_001), dict(expires_at='2026-12-15T11:59:00Z'),
                        dict(workflow_run=dict(self.artifact['workflow_run'], head_sha='b'*40)),
                        dict(workflow_run=dict(self.artifact['workflow_run'], head_repository_id=13))]:
            with self.subTest(changes=changes):
                self.assertIsNone(select([self.run], [dict(self.artifact, **changes)], **self.args))
        self.assertIsNone(select([self.run], [self.artifact, self.artifact], **self.args))
        self.assertIsNone(select([self.run], [], **self.args))

    def test_current_receipt(self):
        valid = dict(version=1, published=0, checkedAt='2026-12-15T12:00:00Z')
        self.assertEqual(current_time(valid, self.now), self.now)
        for changes in [dict(published=1), dict(version=True), dict(checkedAt='2026-12-15T12:01:00Z'),
                        dict(checkedAt='2026-12-14T12:00:00Z')]:
            with self.assertRaises(ValueError):
                current_time(dict(valid, **changes), self.now)


if __name__ == '__main__':
    unittest.main()
