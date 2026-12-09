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

import * as puppeteer from 'puppeteer';
import * as qrcode from 'qrcode-terminal';

export const getInterfaceStatus = async (
  waPage: puppeteer.Page
): Promise<puppeteer.HandleFor<Awaited<ReturnType<any>>>> => {
  return await waPage
    .waitForFunction(
      () => {
        const elLoginWrapper = document.querySelector(
          'body > div > div > .landing-wrapper'
        );
        const elQRCodeCanvas = document.querySelector('canvas');
        if (elLoginWrapper && elQRCodeCanvas) {
          return 'UNPAIRED';
        }

        const streamStatus = WPP?.whatsapp?.Stream?.displayInfo;
        if (['PAIRING', 'RESUMING', 'SYNCING'].includes(streamStatus)) {
          return 'PAIRING';
        }
        const elChat = document.querySelector('.app,.two') as HTMLDivElement;
        if (elChat && elChat.attributes && elChat.tabIndex) {
          return 'CONNECTED';
        }
        return false;
      },
      {
        timeout: 0,
        polling: 100,
      }
    )
    .then(async (element: puppeteer.HandleFor<Awaited<ReturnType<any>>>) => {
      return (await element.evaluate((a: any) => a)) as puppeteer.HandleFor<
        ReturnType<any>
      >;
    })
    .catch(() => null);
};

/**
 * Validates if client is authenticated
 * @returns true if is authenticated, false otherwise
 * @param waPage
 */
export const isAuthenticated = (waPage: puppeteer.Page) => {
  return waPage.evaluate(() => WPP.conn.isRegistered());
};

export const needsToScan = async (waPage: puppeteer.Page) => {
  const connected = await isAuthenticated(waPage);

  return !connected;
};

/** The page did not answer the readiness probe before the deadline. */
export class ChatReadinessTimeoutError extends Error {
  constructor(readonly timeoutMs: number) {
    super(`Chat readiness check did not return within ${timeoutMs}ms`);
    this.name = 'ChatReadinessTimeoutError';
  }
}

/**
 * Checks the live chat readiness flags.
 *
 * `timeoutMs` bounds the page round-trip only when the caller has a deadline
 * (the login wait passes its remaining `deviceSyncTimeout`). Without a
 * deadline the snapshot waits for the page answer, as before.
 */
export const isInsideChat = async (
  waPage: puppeteer.Page,
  timeoutMs?: number
): Promise<boolean> => {
  const readiness = waPage.evaluate(() => {
    // main_ready can fire on the QR screen, so registration is still required.
    // The native stream can reach MAIN even when the ready event was missed.
    return (
      WPP.conn.isRegistered() &&
      (WPP.conn.isMainReady() || WPP.whatsapp?.Stream?.mode === 'MAIN')
    );
  });

  if (!timeoutMs || timeoutMs <= 0) {
    return await readiness;
  }

  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race([
      readiness,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(
          () => reject(new ChatReadinessTimeoutError(timeoutMs)),
          timeoutMs
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
    // A hung page can settle this probe after the deadline: keep it handled
    // so a late rejection never becomes an unhandled rejection.
    void readiness.catch(() => undefined);
  }
};

export const isConnectingToPhone = async (waPage: puppeteer.Page) => {
  return await waPage.evaluate(
    () => WPP.conn.isMainLoaded() && !WPP.conn.isMainReady()
  );
};

export async function asciiQr(code: string): Promise<string> {
  return new Promise((resolve) => {
    qrcode.generate(code, { small: true }, (qrcode) => {
      resolve(qrcode);
    });
  });
}
