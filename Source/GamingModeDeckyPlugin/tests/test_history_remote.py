import copy
import datetime
import importlib.util
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from quick_settings import daily_history, history_imports, history_remote as remote


def fixture():
    days = {(datetime.date(2024, 1, 1) + datetime.timedelta(days=i)).strftime('%m-%d'):
            {'topic': 'Fixture', 'subject': 'Fixture', 'title': {'en': 'Remote title'},
             'intro': {'en': 'Remote story'}, 'media_id': 'fixture'} for i in range(366)}
    return {'schemaVersion': 1, 'revision': 1, 'editorial': {'themes': [{'id': 'fixture', 'topic': 'Fixture'}]},
            'editions': {'entries': []}, 'days': days,
            'images': {'fixture': [{'file': 'fixture.jpg',
                'url': 'https://raw.githubusercontent.com/M2ljay/Eternal-Core/025cf97e92b31bfa83a7ddf9f012397270f62be2/assets/on-this-day/v1/fixture.jpg',
                'subject': 'Fixture', 'bytes': 12, 'sha256': 'a' * 64}]}}


class Response(io.BytesIO):
    status = 200
    headers = {}


class RemoteEditorialTests(unittest.TestCase):
    def setUp(self):
        remote._states.clear()
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.data = fixture()

    def payload(self):
        return json.dumps(self.data).encode()

    def opener(self, payload=None):
        outer = self
        class Opener:
            def open(self, request, timeout):
                outer.assertEqual(request.full_url, remote.CATALOG_URL)
                outer.assertNotIn('api.github.com', request.full_url)
                outer.assertFalse(request.has_header('Authorization'))
                outer.assertFalse(request.has_header('Cookie'))
                outer.assertEqual(timeout, 10)
                return Response(outer.payload() if payload is None else payload)
        return Opener()

    def test_success_is_public_throttled_and_persisted_offline(self):
        with patch.object(remote.urllib.request, 'build_opener', return_value=self.opener()) as transport:
            self.assertEqual(remote.load_remote(self.directory.name)['revision'], 1)
            self.assertEqual(remote.load_remote(self.directory.name)['revision'], 1)
            self.assertEqual(transport.call_count, 1)
        remote._states.clear()
        with patch.object(remote.urllib.request, 'build_opener', side_effect=OSError('offline')) as transport:
            self.assertEqual(remote.load_remote(self.directory.name)['revision'], 1)
            transport.assert_not_called()

    def test_bad_response_and_revision_rollback_preserve_cache(self):
        with patch.object(remote.urllib.request, 'build_opener', return_value=self.opener()):
            remote.load_remote(self.directory.name)
        path = Path(self.directory.name) / 'editorial-catalog-v1.json'
        good = path.read_bytes()
        remote._states[str(path.resolve())]['next'] = 0
        with patch.object(remote.urllib.request, 'build_opener', return_value=self.opener(b'{"schemaVersion":2}')):
            self.assertEqual(remote.load_remote(self.directory.name)['revision'], 1)
        self.assertEqual(path.read_bytes(), good)
        state = remote._states[str(path.resolve())]
        state['data']['revision'] = 10
        state['next'] = 0
        with patch.object(remote.urllib.request, 'build_opener', return_value=self.opener()):
            self.assertEqual(remote.load_remote(self.directory.name)['revision'], 10)
        self.assertEqual(path.read_bytes(), good)

    def test_edited_document_is_applied_after_refresh_without_client_update(self):
        with patch.object(remote.urllib.request, 'build_opener', return_value=self.opener()):
            remote.load_remote(self.directory.name)
        path = Path(self.directory.name) / 'editorial-catalog-v1.json'
        remote._states[str(path.resolve())]['next'] = 0
        self.data['revision'] = 2
        self.data['days']['10-19']['title']['en'] = 'Changed remotely'
        with patch.object(remote.urllib.request, 'build_opener', return_value=self.opener()):
            catalog = remote.apply_remote(self.directory.name, 'en', history_imports.merge_editions)
        theme, _, _ = daily_history.select_editorial(catalog, datetime.date(2026, 10, 19))
        self.assertEqual(theme['title']['en'], 'Changed remotely')

    def test_invalid_media_duplicate_keys_and_oversize_are_rejected(self):
        for mutate in (
            lambda d: d['images']['fixture'][0].update(url='https://evil.invalid/fixture.jpg'),
            lambda d: d['images']['fixture'][0].update(bytes=100000000),
            lambda d: d.update(revision=True),
            lambda d: d.update(days={}),
            lambda d: d['editorial'].update(calendar=[]),
            lambda d: d['editorial'].update(anniversaries=None),
            lambda d: d['editorial']['themes'][0].update(subject_localized=None),
            lambda d: d['editorial']['themes'][0].update(chapters=[{'body': {'en': []}}]),
        ):
            data = copy.deepcopy(self.data)
            mutate(data)
            with self.assertRaises(ValueError):
                remote.parse_document(json.dumps(data).encode())
        with self.assertRaises(ValueError):
            remote.parse_document(b'{"schemaVersion":1,"schemaVersion":1}')
        with self.assertRaises(ValueError):
            remote.parse_document(b' ' * (remote.MAX_BYTES + 1))

    def test_public_snapshot_covers_every_day_and_every_media_byte(self):
        root = Path(__file__).resolve().parents[3]
        public = remote.parse_document((root / 'catalog/on-this-day.json').read_bytes())
        catalog = history_imports.merge_editions(public['editorial'], public['editions'], 'en')
        catalog['_remote_days'] = public['days']
        for offset in range(366):
            day = datetime.date(2024, 1, 1) + datetime.timedelta(days=offset)
            theme, _, _ = daily_history.select_editorial(catalog, day)
            self.assertTrue(theme.get('topic'), day)
        import hashlib
        if not (root / 'assets/on-this-day/v1').is_dir():
            self.skipTest('assets/on-this-day is not checked out (sparse checkout); '
                          'tools/rehost-history-media.py --verify-git checks the bytes from git objects')
        for group in public['images'].values():
            for image in group:
                raw = (root / 'assets/on-this-day/v1' / image['file']).read_bytes()
                self.assertEqual(hashlib.sha256(raw).hexdigest(), image['sha256'])
                self.assertEqual(len(raw), image['bytes'])

    def test_response_attaches_remote_media_to_dynamic_day(self):
        service = daily_history.DailyHistory(self.directory.name, today=lambda: datetime.date(2026, 10, 19))
        history_imports._remote_module = remote
        with patch.object(remote.urllib.request, 'build_opener', return_value=self.opener()):
            story = service.get('en')
        self.assertEqual(story['editorial']['title'], 'Remote title')
        self.assertEqual(story['media'][0]['file'], 'fixture.jpg')
        self.assertEqual(story['media'][0]['sha256'], 'a' * 64)


class ContentSourceTests(unittest.TestCase):
    """The feed and photo URLs come from Source/Shared/CoreContentSources.json (one source for app and plugin)."""
    plugin = Path(__file__).resolve().parents[1]
    repo = Path(__file__).resolve().parents[3]

    def setUp(self):
        remote._states.clear()
        remote._fallback_logged = False
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)

    def test_backend_copies_are_byte_identical_to_the_shared_file(self):
        shared = (self.repo / 'Source/Shared/CoreContentSources.json').read_bytes()
        self.assertEqual((self.plugin / 'quick_settings/content_sources.json').read_bytes(), shared)
        shipped = self.repo / 'Source/Playhub/Assets/GamingModeDeckyPlugin/gaming-mode/quick_settings'
        self.assertEqual((shipped / 'content_sources.json').read_bytes(), shared)
        self.assertEqual((shipped / 'history_remote.py').read_bytes(),
                         (self.plugin / 'quick_settings/history_remote.py').read_bytes())

    def test_feed_url_is_the_fork_content_branch_with_upstream_as_fallback(self):
        shared = json.loads((self.repo / 'Source/Shared/CoreContentSources.json').read_text(encoding='utf-8'))
        self.assertEqual(remote.CATALOG_URL, 'https://raw.githubusercontent.com/M2ljay/Eternal-Core/'
                         + shared['fork']['ref'] + '/catalog/on-this-day.json')
        self.assertEqual(remote.UPSTREAM_CATALOG_URL,
                         'https://raw.githubusercontent.com/LoZazaMastro/Playhub/main/catalog/on-this-day.json')

    def test_image_allowlist_accepts_fork_and_upstream_hosts_only(self):
        commit = '025cf97e92b31bfa83a7ddf9f012397270f62be2'
        allowed = (
            f'https://raw.githubusercontent.com/M2ljay/Eternal-Core/{commit}/assets/on-this-day/v1/fixture.jpg',
            'https://raw.githubusercontent.com/M2ljay/Eternal-Core/content/assets/on-this-day/v1/fixture.jpg',
            'https://raw.githubusercontent.com/LoZazaMastro/Playhub/main/assets/on-this-day/v1/fixture.jpg',
            f'https://raw.githubusercontent.com/LoZazaMastro/Playhub/{"0" * 40}/assets/on-this-day/v1/fixture.jpg',
        )
        refused = (
            'https://raw.githubusercontent.com/someone/Eternal-Core/main/assets/on-this-day/v1/fixture.jpg',
            'https://raw.githubusercontent.com/M2ljay/Other/main/assets/on-this-day/v1/fixture.jpg',
            'https://raw.githubusercontent.com/M2ljay/Eternal-Core/m4/main/assets/on-this-day/v1/fixture.jpg',
            'https://raw.githubusercontent.com/M2ljay/Eternal-Core/dev/assets/on-this-day/v1/fixture.jpg',
            f'https://raw.githubusercontent.com/M2ljay/Eternal-Core/{commit}/assets/on-this-day/v2/fixture.jpg',
            f'http://raw.githubusercontent.com/M2ljay/Eternal-Core/{commit}/assets/on-this-day/v1/fixture.jpg',
            f'https://raw.githubusercontent.com.evil/M2ljay/Eternal-Core/{commit}/assets/on-this-day/v1/fixture.jpg',
        )
        for url in allowed:
            data = fixture()
            data['images']['fixture'][0]['url'] = url
            self.assertEqual(remote.parse_document(json.dumps(data).encode())['revision'], 1, url)
        for url in refused:
            data = fixture()
            data['images']['fixture'][0]['url'] = url
            with self.assertRaises(ValueError, msg=url):
                remote.parse_document(json.dumps(data).encode())

    def test_public_snapshot_names_only_fork_photos(self):
        text = (self.repo / 'catalog/on-this-day.json').read_text(encoding='utf-8')
        self.assertNotIn('LoZazaMastro', text)
        self.assertIn('https://raw.githubusercontent.com/M2ljay/Eternal-Core/', text)

    def test_invalid_sources_are_refused(self):
        good = json.loads((self.repo / 'Source/Shared/CoreContentSources.json').read_text(encoding='utf-8'))
        for mutate in (
            lambda d: d.update(host='https://evil.example/'),
            lambda d: d['fork'].update(repository='M2ljay'),
            lambda d: d['fork'].update(ref='a/b'),
            lambda d: d['onThisDayImages'].update(commit='main'),
            lambda d: d.update(onThisDay='../x.json'),
            lambda d: d.update(onThisDay='catalog/../x.json'),
            lambda d: d.update(schemaVersion=2),
        ):
            data = copy.deepcopy(good)
            mutate(data)
            path = Path(self.directory.name) / 'sources.json'
            path.write_text(json.dumps(data), encoding='utf-8')
            with self.assertRaises(ValueError):
                remote.load_sources(path)

    def _opener(self, responses, seen):
        class Opener:
            def open(self, request, timeout):
                seen.append(request.full_url)
                result = responses[request.full_url]
                if isinstance(result, Exception):
                    raise result
                return Response(result)
        return Opener()

    def test_fork_feed_wins_and_upstream_is_not_asked(self):
        seen = []
        responses = {remote.CATALOG_URL: json.dumps(fixture()).encode()}
        with patch.object(remote.urllib.request, 'build_opener', return_value=self._opener(responses, seen)):
            self.assertEqual(remote.load_remote(self.directory.name)['revision'], 1)
        self.assertEqual(seen, [remote.CATALOG_URL])

    def test_missing_fork_feed_falls_back_to_upstream_and_logs_once(self):
        def missing():
            return remote.urllib.error.HTTPError(remote.CATALOG_URL, 404, 'Not Found', {}, None)
        seen = []
        responses = {remote.CATALOG_URL: missing(), remote.UPSTREAM_CATALOG_URL: json.dumps(fixture()).encode()}
        with patch.object(remote.urllib.request, 'build_opener', return_value=self._opener(responses, seen)), \
                self.assertLogs('core.editorial', 'WARNING') as logs:
            self.assertEqual(remote.load_remote(self.directory.name)['revision'], 1)
            path = Path(self.directory.name) / 'editorial-catalog-v1.json'
            remote._states[str(path.resolve())]['next'] = 0
            responses[remote.CATALOG_URL] = missing()
            self.assertEqual(remote.load_remote(self.directory.name)['revision'], 1)
        self.assertEqual(seen, [remote.CATALOG_URL, remote.UPSTREAM_CATALOG_URL] * 2)
        self.assertEqual(len(logs.output), 1)

    def test_other_fork_failures_do_not_fall_back(self):
        seen = []
        responses = {remote.CATALOG_URL: remote.urllib.error.HTTPError(remote.CATALOG_URL, 500, 'Error', {}, None),
                     remote.UPSTREAM_CATALOG_URL: json.dumps(fixture()).encode()}
        with patch.object(remote.urllib.request, 'build_opener', return_value=self._opener(responses, seen)):
            self.assertIsNone(remote.load_remote(self.directory.name))
        self.assertEqual(seen, [remote.CATALOG_URL])


if __name__ == '__main__':
    unittest.main()
