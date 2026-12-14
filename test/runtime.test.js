// Check the boundary before enabling execution of recovered HTML.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {isolatedDocument} from '../runtime/isolation.js';
test('restrictive CSP precedes untrusted markup',()=>{const s=isolatedDocument('<script>1</script>');assert.ok(s.indexOf("connect-src 'none'")<s.indexOf('<script>'));assert.ok(s.includes("form-action 'none'"));});
test('rejects oversized HTML',()=>assert.throws(()=>isolatedDocument('a'.repeat(16385))));
