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

export function base64MimeType(encoded: string) {
  let result = null;
  if (typeof encoded !== 'string') {
    return result;
  }

  // Match the MIME type on its own and look for the comma separately: a
  // trailing `.*,.*` in the pattern backtracks quadratically when the input
  // has no comma, which blocks the event loop on large base64 strings.
  const mime = /data:([a-zA-Z0-9]+\/[a-zA-Z0-9-.+]+)/.exec(encoded);
  if (mime && encoded.indexOf(',', mime.index + mime[0].length) !== -1) {
    result = mime[1];
  }

  return result;
}
