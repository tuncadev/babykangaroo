"""Google Tag Manager / GA4 Admin API calls as the BabyKangaroo ads service account.

    python3 scripts/ads/google_api.py METHOD URL [JSON_BODY]

Keyless: the gcloud login (shop@babykangaroo.shop) impersonates GOOGLE_ADS_SERVICE_ACCOUNT, which has GTM
(account 6399824147, container 283498455) admin + publish and GA4 (account 413371988) admin. Prints the HTTP
status and the JSON answer; never prints the token. Import `call` for scripted changes.
"""
import json, os, pathlib, subprocess, sys, time, urllib.error, urllib.request

SCOPES = ' '.join('https://www.googleapis.com/auth/' + s for s in [
    'tagmanager.edit.containers', 'tagmanager.edit.containerversions', 'tagmanager.publish',
    'tagmanager.manage.users', 'analytics.edit', 'analytics.readonly', 'analytics.manage.users.readonly', 'analytics.manage.users'])
CACHE = pathlib.Path.home() / '.cache/babykangaroo-ads-token.json'


def token():
    """Keyless: shop@'s gcloud login impersonates the ads service account (Workspace blocks key files)."""
    if CACHE.exists():
        data = json.loads(CACHE.read_text())
        if data['exp'] > time.time() + 60:
            return data['token']
    account = os.environ.get('GOOGLE_ADS_SERVICE_ACCOUNT', 'bk-ads@babykangaroo-shop-ads.iam.gserviceaccount.com')
    value = subprocess.run(['gcloud', 'auth', 'print-access-token', f'--impersonate-service-account={account}', '--scopes=' + SCOPES.replace(' ', ',')],
                           capture_output=True, text=True, check=True).stdout.strip()
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    CACHE.write_text(json.dumps({'token': value, 'exp': time.time() + 3000}))
    CACHE.chmod(0o600)
    return value


def call(method, url, body=None):
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(url, data=data, method=method, headers={'Authorization': f'Bearer {token()}', 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(request) as reply:
            text = reply.read().decode()
            return reply.status, json.loads(text) if text else {}
    except urllib.error.HTTPError as error:
        return error.code, json.loads(error.read().decode() or '{}')


if __name__ == '__main__':
    status, result = call(sys.argv[1], sys.argv[2], json.loads(sys.argv[3]) if len(sys.argv) > 3 else None)
    print(status)
    print(json.dumps(result, indent=1, ensure_ascii=False))
