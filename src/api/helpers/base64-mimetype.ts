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
  if (typeof encoded !== 'string') {
    return null;
  }

  // A data URL must have its MIME type and comma on the same line.
  // Look for the delimiter once per line instead of backtracking through it.
  const pattern = /data:([a-zA-Z0-9]+\/[a-zA-Z0-9-.+]+)/;
  for (const line of encoded.split(/[\n\r\u2028\u2029]/)) {
    const comma = line.lastIndexOf(',');
    if (comma === -1) continue;
    const mime = pattern.exec(line.slice(0, comma));
    if (mime) return mime[1];
  }

  return null;
}
