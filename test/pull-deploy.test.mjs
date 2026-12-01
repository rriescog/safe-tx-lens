import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const script = resolve('deploy/pull-deploy.sh');
const OLD = `sha256:${'a'.repeat(64)}`;
const NEW = `sha256:${'b'.repeat(64)}`;
const hasJq = spawnSync('jq', ['--version']).status === 0;

// The registry, the proof tool and Docker are replaced by stubs that record
// every call, so the script's decisions can be checked without a server.
function sandbox({ running = OLD } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'pull-deploy-'));
  const app = join(root, 'app'), bin = join(root, 'bin'), image = join(root, 'image');
  for (const dir of [app, bin, image]) mkdirSync(dir);
  for (const file of ['compose.yaml', 'compose.tenderly.yaml', 'compose.etherscan.yaml', 'compose.oklink.yaml', 'Caddyfile']) cpSync(join('deploy', file), join(image, file));
  writeFileSync(join(image, 'compose.yaml'), `# new release\n${readFileSync('deploy/compose.yaml', 'utf8')}`);
  writeFileSync(join(app, 'safe-api-key'), 'key');
  writeFileSync(join(app, 'compose.yaml'), '# old release\n');
  writeFileSync(join(app, 'Caddyfile'), '# old caddy\n');
  if (running) writeFileSync(join(app, '.env'), `DOMAIN=example.org\nIMAGE=ghcr.io/o/r@${running}\n`);
  const stub = (name, body) => { writeFileSync(join(bin, name), `#!/usr/bin/env bash\necho "${name} $*" >> "$STUB_LOG"\n${body}\n`); chmodSync(join(bin, name), 0o755); };
  stub('curl', 'case "$*" in *"/token?"*) echo \'{"token":"t"}\';; *) [[ -n "$STUB_DIGEST" ]] && printf "HTTP/2 200\\r\\nDocker-Content-Digest: %s\\r\\n\\r\\n" "$STUB_DIGEST";; esac');
  stub('gh', 'exit "${STUB_VERIFY:-0}"');
  stub('sleep', 'exit 0');
  stub('docker', `case "$1" in
    create) echo cid;;
    cp) cp -R "$STUB_IMAGE/." "$3";;
    run) exit "\${STUB_CADDY:-0}";;
    inspect) if [[ -n "\${STUB_UNHEALTHY:-}" ]] && grep -q "$STUB_UNHEALTHY" .env; then echo starting; else echo healthy; fi;;
    compose) case " $* " in *" config "*) exit "\${STUB_CONFIG:-0}";; *" ps "*) echo appid;; esac;;
  esac`);
  const conf = join(root, 'conf');
  writeFileSync(conf, `APP_DIR=${app}\nDOMAIN=example.org\nIMAGE_REPO=ghcr.io/o/r\nIMAGE_TAG=main\nSOURCE_REPO=o/r\nSIGNER_WORKFLOW=.github/workflows/ci-cd.yml\nSOURCE_REF=refs/heads/main\nHEALTH_TIMEOUT=6\nETHERSCAN_ENABLED=false\n`);
  const log = join(root, 'log');
  writeFileSync(log, '');
  const run = (env = {}) => {
    const result = spawnSync('bash', [script, conf], { encoding: 'utf8', env: { PATH: `${bin}:${process.env.PATH}`, STUB_LOG: log, STUB_IMAGE: image, STUB_DIGEST: NEW, ...env } });
    return { ...result, calls: readFileSync(log, 'utf8'), env: existsSync(join(app, '.env')) ? readFileSync(join(app, '.env'), 'utf8') : '', compose: readFileSync(join(app, 'compose.yaml'), 'utf8') };
  };
  return { app, conf, run };
}

test('the deploy script is valid bash', () => { execFileSync('bash', ['-n', script]); });

test('pull deployment', { skip: !hasJq && 'jq is not installed' }, async t => {
  await t.test('does nothing when the published image is already running', () => {
    const { run } = sandbox();
    const result = run({ STUB_DIGEST: OLD });
    assert.equal(result.status, 0);
    assert.doesNotMatch(result.calls, /^(docker|gh) /m);
  });

  await t.test('deploys a new image only after its provenance is verified', () => {
    const { run, app } = sandbox();
    const result = run();
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, new RegExp(`DEPLOYED ghcr.io/o/r@${NEW}`));
    assert.match(result.calls, new RegExp(`gh attestation verify oci://ghcr.io/o/r@${NEW} --bundle-from-oci --repo o/r --signer-workflow o/r/.github/workflows/ci-cd.yml --source-ref refs/heads/main --deny-self-hosted-runners`));
    assert.ok(result.calls.indexOf('gh attestation verify') < result.calls.indexOf('docker pull'), 'verification must come before the image is pulled');
    assert.match(result.env, new RegExp(`^IMAGE=ghcr.io/o/r@${NEW}$`, 'm'));
    assert.match(result.compose, /^# new release/);
    assert.match(readFileSync(join(app, 'previous', '.env'), 'utf8'), new RegExp(OLD));
    assert.match(result.calls, /docker compose --env-file \.env -f compose\.yaml up -d/);
    assert.match(result.calls, /caddy reload/);
  });

  await t.test('refuses an image without valid provenance and leaves everything as it was', () => {
    const { run, app } = sandbox();
    const result = run({ STUB_VERIFY: '1' });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /REFUSED sha256:b+: no valid proof that o\/r built it from refs\/heads\/main/);
    assert.doesNotMatch(result.calls, /^docker /m);
    assert.match(result.env, new RegExp(OLD));
    assert.match(result.compose, /^# old release/);
    assert.equal(existsSync(join(app, 'rejected-digests')), false, 'a failed proof is retried, not remembered');
  });

  await t.test('refuses a broken configuration before touching the running service', () => {
    for (const env of [{ STUB_CONFIG: '1' }, { STUB_CADDY: '1' }]) {
      const result = sandbox().run(env);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /is invalid/);
      assert.doesNotMatch(result.calls, / up -d/);
      assert.match(result.env, new RegExp(OLD));
      assert.match(result.compose, /^# old release/);
    }
  });

  await t.test('goes back to the previous version when the new one is unhealthy, and does not retry it', () => {
    const { run, app } = sandbox();
    const result = run({ STUB_UNHEALTHY: NEW });
    assert.equal(result.status, 1);
    assert.match(result.stderr, new RegExp(`ROLLED BACK to ghcr.io/o/r@${OLD}`));
    assert.match(result.env, new RegExp(`^IMAGE=ghcr.io/o/r@${OLD}$`, 'm'));
    assert.match(result.compose, /^# old release/);
    assert.equal(readFileSync(join(app, 'rejected-digests'), 'utf8').trim(), NEW);
    const again = run({ STUB_UNHEALTHY: NEW });
    assert.equal(again.status, 0);
    assert.equal(again.calls, result.calls.replace(/$/, '') + 'curl ' + again.calls.slice(result.calls.length).replace(/^curl /, ''), 'the second run only asks the registry');
    assert.doesNotMatch(again.calls.slice(result.calls.length), /^(docker|gh) /m);
  });

  await t.test('stops on an unusable registry answer or a missing key file', () => {
    assert.match(sandbox().run({ STUB_DIGEST: 'sha256:short' }).stderr, /no usable digest/);
    assert.match(sandbox().run({ STUB_DIGEST: '' }).stderr, /registry manifest request failed|no usable digest/);
    const box = sandbox();
    writeFileSync(box.conf, readFileSync(box.conf, 'utf8').replace('ETHERSCAN_ENABLED=false', 'ETHERSCAN_ENABLED=true'));
    const result = box.run();
    assert.match(result.stderr, /ETHERSCAN_ENABLED is true but .*etherscan-api-key is missing/);
    assert.doesNotMatch(result.calls, / up -d/);
  });
});

test('every workflow action is pinned to a commit and the image carries signed provenance', () => {
  for (const file of ['.github/workflows/ci-cd.yml', '.github/workflows/quality.yml']) {
    const uses = [...readFileSync(file, 'utf8').matchAll(/uses:\s*(\S+)/g)].map(match => match[1]);
    assert.ok(uses.length > 0);
    for (const action of uses) assert.match(action, /^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/, `${file}: ${action} is not pinned to a commit`);
  }
  const workflow = readFileSync('.github/workflows/ci-cd.yml', 'utf8');
  assert.match(workflow, /uses: actions\/attest@[0-9a-f]{40}[^\n]*\n\s+with:\n\s+subject-name: ghcr\.io\/\$\{\{ github\.repository \}\}\n\s+subject-digest: \$\{\{ steps\.build\.outputs\.digest \}\}\n\s+push-to-registry: true/);
  const dockerfile = readFileSync('Dockerfile', 'utf8');
  for (const file of ['compose.yaml', 'compose.tenderly.yaml', 'compose.etherscan.yaml', 'compose.oklink.yaml', 'Caddyfile']) assert.match(dockerfile, new RegExp(`COPY [^\\n]*deploy/${file.replace('.', '\\.')}[^\\n]* \\./deploy/`));
});
