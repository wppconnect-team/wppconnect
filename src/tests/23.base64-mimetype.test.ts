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
import { base64MimeType } from '../api/helpers/base64-mimetype';

describe('Base64 MIME type', () => {
  it('finds the type before the comma, including after a non-header prefix', () => {
    assert.strictEqual(
      base64MimeType('prefix,data:image/png;base64,AA=='),
      'image/png'
    );
    assert.strictEqual(
      base64MimeType('data:application/json,'),
      'application/json'
    );
    assert.strictEqual(base64MimeType('data:text/plain'), null);
  });

  it('does not use a delimiter on a different line', () => {
    for (const lineEnd of ['\n', '\r', '\r\n', '\u2028', '\u2029']) {
      assert.strictEqual(
        base64MimeType('data:text/plain' + lineEnd + 'hello,world'),
        null
      );
      assert.strictEqual(
        base64MimeType(
          'data:text/plain' + lineEnd + 'data:image/png;base64,AA=='
        ),
        'image/png'
      );
    }
  });
});
