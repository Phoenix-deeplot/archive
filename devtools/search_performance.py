"""Read-only search reports. Store private snapshots outside the deployed site."""
import argparse
import datetime as dt
import json
import os
from pathlib import Path
import re
import urllib.parse as url
import urllib.request as http
import xml.etree.ElementTree as ET

SITE = 'https://books.zhitree.cn/'


def request(endpoint, payload=None, token=None):
    headers = {'Content-Type': 'application/json'}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    data = None if payload is None else json.dumps(payload).encode()
    with http.urlopen(http.Request(endpoint, headers=headers, data=data), timeout=20) as response:
        return json.load(response)


def google(page, env, start, end):
    token = env['GSC_ACCESS_TOKEN']
    site = env.get('GSC_SITE') or SITE
    inspection = request('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect',
                         {'inspectionUrl': page, 'siteUrl': site}, token)
    info = inspection['inspectionResult']['indexStatusResult']
    endpoint = 'https://www.googleapis.com/webmasters/v3/sites/' + url.quote(site, safe='') + '/searchAnalytics/query'
    query = {'startDate': start, 'endDate': end, 'dimensions': ['query'], 'rowLimit': 25000,
             'dimensionFilterGroups': [{'filters': [{'dimension': 'page', 'operator': 'equals', 'expression': page}]}]}
    rows = request(endpoint, query, token).get('rows', [])
    return {'index_verdict': info.get('verdict'), 'coverage': info.get('coverageState'),
            'canonical': info.get('googleCanonical'), 'start': start, 'end': end,
            'keywords': [{'query': r['keys'][0], 'impressions': r['impressions'], 'clicks': r['clicks']}
                         for r in rows]}


def bing(page, env):
    def get(method, field):
        params = {'siteUrl': env.get('BING_SITE') or SITE, field: page, 'apikey': env['BING_WEBMASTER_API_KEY']}
        return request('https://ssl.bing.com/webmaster/api.svc/json/' + method + '?' + url.urlencode(params))['d']
    info = get('GetUrlInfo', 'url')
    rows = get('GetPageQueryStats', 'page')
    # IsPage / HTTP 200 alone cannot certify index inclusion. Preserve the provider's reporting dates.
    return {'indexed': info.get('IsIndexed'), 'last_crawled': info.get('LastCrawledDate'),
            'http_status': info.get('HttpStatus'), 'is_page': info.get('IsPage'),
            'keywords': [{'query': r['Query'], 'date': r.get('Date'), 'impressions': r['Impressions'],
                          'clicks': r['Clicks']} for r in rows or []]}


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('ids', nargs='*', help='Current or archived article IDs. Defaults to a rotating sitemap sample.')
    cli.add_argument('--limit', type=int, default=10)
    cli.add_argument('--sitemap', type=Path, default=Path('dist/sitemap-articles.xml'))
    cli.add_argument('--output', type=Path, default=Path.home() / '.zhitree' / 'search')
    cli.add_argument('--bing-inspections', type=Path, help='Optional Bing URL Inspection results as {"/c/id": true/false}')
    args = cli.parse_args()
    env = os.environ
    checks = json.loads(args.bing_inspections.read_text(encoding='utf-8')) if args.bing_inspections else {}
    if not any((env.get('GSC_ACCESS_TOKEN'), env.get('BING_WEBMASTER_API_KEY'), checks)):
        cli.error('Set GSC_ACCESS_TOKEN or BING_WEBMASTER_API_KEY or provide --bing-inspections')
    today = dt.date.today()
    end = today - dt.timedelta(days=3)
    start = end - dt.timedelta(days=27)
    pages = [SITE + 'c/' + sid for sid in args.ids]
    if not pages:
        pages = [loc.text for loc in ET.parse(args.sitemap).findall('{*}url/{*}loc')]
        if not pages or args.limit < 1:
            cli.error('Empty sitemap or invalid limit')
        offset = (today.toordinal() * args.limit) % len(pages)
        pages = (pages[offset:] + pages[:offset])[:args.limit]
    report = {'date': str(today), 'pages': {}}
    failures = 0
    for page in dict.fromkeys(pages):
        if not re.fullmatch(re.escape(SITE) + r'c/[a-zA-Z0-9_-]{4,32}', page):
            cli.error('Invalid article URL')
        row = report['pages'][page] = {}
        for engine, key in [('google', 'GSC_ACCESS_TOKEN'), ('bing', 'BING_WEBMASTER_API_KEY')]:
            if not env.get(key):
                continue
            try:
                row[engine] = google(page, env, str(start), str(end)) if engine == 'google' else bing(page, env)
            except Exception as exc:
                # urllib exceptions may contain the API key in their URL.
                row[engine] = {'error': type(exc).__name__, 'status': getattr(exc, 'code', None)}
                failures += 1
        inspected = checks.get(url.urlsplit(page).path)
        if isinstance(inspected, bool):
            row.setdefault('bing', {}).update(indexed=inspected, index_source='manual_inspection')
    args.output.mkdir(parents=True, exist_ok=True)
    target = args.output / (dt.datetime.now().strftime('%Y%m%d-%H%M%S-%f') + '.json')
    target.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf8')
    print(len(report['pages']), 'URLs,', failures, 'errors.', target)
    return int(bool(failures))


if __name__ == '__main__':
    raise SystemExit(main())
