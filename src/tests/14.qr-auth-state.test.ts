/*
 * This file is part of WPPConnect.
 *
 * WPPConnect is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Lesser General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * WPPConnect is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU Lesser General Public License for more details.
 *
 * You should have received a copy of the GNU Lesser General Public License
 * along with WPPConnect.  If not, see <https://www.gnu.org/licenses/>.
 */

import * as assert from 'assert';
import { runInNewContext } from 'vm';
import { Page } from 'puppeteer';
import { HostLayer } from '../api/layers/host.layer';
import { defaultOptions } from '../config/create-config';
import { isInsideChat } from '../controllers/auth';

class SessionPage {
  registered = false;
  ready = true;
  mode?: string;
  hang = false;
  delayMs = 0;
  evaluations = 0;
  isClosed() {
    return false;
  }
  async evaluate(fn: () => unknown) {
    this.evaluations++;
    if (this.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.delayMs));
    }
    if (this.hang) {
      return new Promise<unknown>(() => undefined);
    }
    return runInNewContext(`(${fn.toString()})()`, {
      WPP: {
        conn: {
          isRegistered: () => this.registered,
          isMainReady: () => this.ready,
        },
        whatsapp: this.mode ? { Stream: { mode: this.mode } } : undefined,
      },
    });
  }
}

class SessionHost extends HostLayer {
  errors: string[] = [];
  protected async initialize() {}
  protected log(_level?: string, message?: unknown) {
    if (message) this.errors?.push(String(message));
  }
  checkChat(timeoutMs?: number) {
    return this.checkInChat(timeoutMs);
  }
  get inChat() {
    return this.isInChat;
  }
  begin() {
    this.isStarted = true;
    this.isLogged = true;
  }
}

describe('QR session chat readiness', () => {
  it('loads the current WhatsApp version by default instead of an unavailable pin', () => {
    assert.strictEqual(defaultOptions.whatsappVersion, '');
    const page = new SessionPage();
    const client = new SessionHost(page as unknown as Page, 'current-version');
    assert.strictEqual(client.options.whatsappVersion, '');
  });

  it('preserves an explicit WhatsApp version override', () => {
    const page = new SessionPage();
    const version = '2.3000.1051471615';
    const client = new SessionHost(page as unknown as Page, 'pinned-version', {
      whatsappVersion: version,
    });
    assert.strictEqual(client.options.whatsappVersion, version);
  });
  it('does not fail login when a status callback throws during the readiness poll', async () => {
    const page = new SessionPage();
    page.registered = true;
    const client = new SessionHost(page as unknown as Page, 'throwing-status');
    client.statusFind = () => {
      throw new Error('status callback failed');
    };
    client.begin();
    assert.strictEqual(await client.waitForInChat(), true);
    assert.ok(
      client.errors.some((message) =>
        message.includes('status callback failed')
      )
    );
  });
  it('reports real chat entry when registration completes after the early ready event', async () => {
    const page = new SessionPage();
    page.registered = true;
    const client = new SessionHost(page as unknown as Page, 'paired');
    const statuses: string[] = [];
    client.statusFind = (status) => statuses.push(status);
    client.begin();
    assert.strictEqual(await client.waitForInChat(), true);
    assert.deepStrictEqual(statuses, ['inChat']);
  });

  it('emits one inChat notification when the event and readiness poll both observe readiness', async () => {
    const page = new SessionPage();
    page.registered = true;
    const client = new SessionHost(page as unknown as Page, 'deduplicated');
    const statuses: string[] = [];
    client.statusFind = (status) => statuses.push(status);
    await client.checkChat();
    await client.checkChat();
    assert.deepStrictEqual(statuses, ['inChat']);
  });
  it('does not emit inChat for an unpaired session with a latched main_ready', async () => {
    const page = new SessionPage();
    const client = new SessionHost(page as unknown as Page, 'unpaired');
    const statuses: string[] = [];
    client.statusFind = (status) => statuses.push(status);
    await client.checkChat();
    assert.strictEqual(client.inChat, false);
    assert.deepStrictEqual(statuses, []);
  });

  it('accepts a registered MAIN stream when the ready event was missed', async () => {
    const page = new SessionPage();
    page.ready = false;
    page.mode = 'MAIN';
    const client = new SessionHost(page as unknown as Page, 'missed-ready');
    const statuses: string[] = [];
    client.statusFind = (status) => statuses.push(status);

    await client.checkChat();
    assert.deepStrictEqual(statuses, []);

    page.registered = true;
    page.mode = 'SYNCING';
    await client.checkChat();
    assert.deepStrictEqual(statuses, []);

    page.mode = 'MAIN';
    client.begin();
    assert.strictEqual(await client.waitForInChat(), true);
    await client.checkChat();
    assert.deepStrictEqual(statuses, ['inChat']);
  });

  it('requires registration and ready state together in one page evaluation', async () => {
    const page = new SessionPage();
    assert.strictEqual(await isInsideChat(page as unknown as Page), false);
    page.registered = true;
    page.ready = false;
    assert.strictEqual(await isInsideChat(page as unknown as Page), false);
    page.ready = true;
    assert.strictEqual(await isInsideChat(page as unknown as Page), true);
    page.registered = false;
    assert.strictEqual(await isInsideChat(page as unknown as Page), false);
    assert.strictEqual(page.evaluations, 4);
  });

  it('bounds a readiness probe the page never answers', async () => {
    const page = new SessionPage();
    page.registered = true;
    page.hang = true;
    const started = Date.now();

    await assert.rejects(
      () => isInsideChat(page as unknown as Page, 25),
      (error: Error) => error.name === 'ChatReadinessTimeoutError'
    );
    assert.ok(Date.now() - started < 2000);
  });

  it('honors deviceSyncTimeout while the page stops answering readiness probes', async () => {
    const page = new SessionPage();
    page.registered = true;
    page.hang = true;
    const client = new SessionHost(page as unknown as Page, 'hung-probe', {
      deviceSyncTimeout: 250,
    });
    client.begin();
    const started = Date.now();

    assert.strictEqual(await client.waitForInChat(), false);
    assert.ok(Date.now() - started < 3000);
    assert.strictEqual(page.evaluations, 1);
    assert.strictEqual(client.inChat, false);
  });

  it('checks for readiness when the sync budget is shorter than the polling interval', async () => {
    const page = new SessionPage();
    page.registered = true;
    const client = new SessionHost(page as unknown as Page, 'short-budget', {
      deviceSyncTimeout: 250,
    });
    client.begin();

    assert.strictEqual(await client.waitForInChat(), true);
    assert.strictEqual(page.evaluations, 1);
  });

  it('waits for a slow but answering page inside the deviceSyncTimeout budget', async function () {
    this.timeout(10000);
    const page = new SessionPage();
    page.registered = true;
    // A renderer still busy with the sync can answer after the poll interval.
    page.delayMs = 1400;
    const client = new SessionHost(page as unknown as Page, 'slow-probe', {
      deviceSyncTimeout: 6000,
    });
    client.begin();
    const started = Date.now();

    assert.strictEqual(await client.waitForInChat(), true);
    assert.ok(Date.now() - started < 6000);
    assert.strictEqual(client.inChat, true);
  });

  it('keeps the last known state when a readiness probe times out', async () => {
    const page = new SessionPage();
    page.registered = true;
    const client = new SessionHost(page as unknown as Page, 'preserve-state');
    await client.checkChat();
    assert.strictEqual(client.inChat, true);

    page.hang = true;
    await client.checkChat(20);
    assert.strictEqual(client.inChat, true);
  });
});
