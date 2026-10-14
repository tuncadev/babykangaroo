"""Run the supplier WP-CLI tools against local WordPress or the production server.

Both environments run the same PHP files with the same input, so they stay consistent.
Products are always addressed by supplier key (_bk_viorina_key), never by post ID.
"""
import atexit
import json
import os
import secrets
import shlex
import subprocess
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
SSH_HOST = 'babykangaroo'
SERVER_ROOT = '/home/citymody/babykangaroo.shop'
# Each run gets its own folder (tools + work files), removed when the run ends: nothing operational
# (tools, plans with wholesale costs, receipts) stays on the shared server. Receipts are fetched first.
SERVER_TOOLS = f'{SERVER_ROOT}/deploy-state/supplier/run-{os.getpid()}-{secrets.token_hex(4)}'
_used = []


@atexit.register
def _cleanup_server():
    if _used:
        subprocess.run(['ssh', SSH_HOST, f'rm -rf -- {shlex.quote(SERVER_TOOLS)}'], capture_output=True)
# PHP tools shipped to the server with every run (operational scripts, not served application code).
TOOLS = [HERE / 'export.php', HERE / 'apply.php', HERE / 'rollback.php', HERE / 'products.php', HERE / 'rename_option.php', HERE / 'addons_migrate.php',
         ROOT / 'scripts/viorina-import/CatalogImporter.php', ROOT / 'scripts/viorina-import/MediaImporter.php']


class Environment:
    def __init__(self, name):
        self.name = name

    def wp_eval(self, script, *args, check=True):
        raise NotImplementedError

    def put(self, local_path, remote_name):
        """Make a local file available to this environment's tools; returns its path there."""
        raise NotImplementedError

    def get(self, path, local_path):
        raise NotImplementedError

    def export(self):
        """Supplier items by key; product add-ons (parent key -> add-ons) are kept on self.addons."""
        data = json.loads(self.wp_eval('export.php'))
        self.addons = data.get('addons') or {}
        return {item['key']: item for item in data['items']}


class Local(Environment):
    def __init__(self):
        super().__init__('local')

    def wp_eval(self, script, *args, check=True):
        tool = Path(script) if Path(script).is_absolute() else HERE / script
        result = subprocess.run(['wp', f'--path={ROOT / "wp"}', '--skip-themes', 'eval-file', str(tool), *map(str, args)],
                                capture_output=True, text=True)
        if check and result.returncode:
            raise RuntimeError(f'local {script} failed: {result.stderr.strip() or result.stdout.strip()}')
        return result.stdout

    def put(self, local_path, remote_name):
        return str(Path(local_path).resolve())

    def get(self, path, local_path):
        if Path(path).resolve() != Path(local_path).resolve():
            Path(local_path).write_bytes(Path(path).read_bytes())


class Server(Environment):
    def __init__(self, workdir):
        super().__init__('server')
        self.workdir = f'{SERVER_TOOLS}/{workdir}'
        self._ready = False

    def _ssh(self, command, check=True):
        result = subprocess.run(['ssh', SSH_HOST, command], capture_output=True, text=True)
        if check and result.returncode:
            raise RuntimeError(f'server command failed: {result.stderr.strip() or result.stdout.strip()}')
        return result.stdout

    def _ensure_tools(self):
        if self._ready:
            return
        self._ssh(f'install -d -m 700 {shlex.quote(SERVER_TOOLS)} {shlex.quote(self.workdir)}')
        _used.append(self)
        subprocess.run(['scp', '-q', *map(str, TOOLS), f'{SSH_HOST}:{SERVER_TOOLS}/'], check=True)
        self._ready = True

    def wp_eval(self, script, *args, check=True):
        self._ensure_tools()
        command = ' '.join(['cd', shlex.quote(f'{SERVER_ROOT}/wp'), '&&', 'wp', '--skip-themes', 'eval-file',
                            shlex.quote(f'{SERVER_TOOLS}/{script}'), *(shlex.quote(str(a)) for a in args)])
        return self._ssh(command, check=check)

    def put(self, local_path, remote_name):
        self._ensure_tools()
        target = f'{self.workdir}/{remote_name}'
        if Path(local_path).is_dir():  # scp -r would nest into an existing directory.
            self._ssh(f'rm -rf -- {shlex.quote(target)}')
        subprocess.run(['scp', '-q', '-r', str(local_path), f'{SSH_HOST}:{target}'], check=True)
        return target

    def get(self, path, local_path):
        subprocess.run(['scp', '-q', f'{SSH_HOST}:{path}', str(local_path)], check=True)
