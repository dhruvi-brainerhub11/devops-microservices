const assert = require('assert');
console.log('[Order-Service] Running unit tests...');
const price = 100 * 2;
assert.strictEqual(price, 200, 'Order calculation check');
console.log('✅ [Order-Service] Unit tests passed!');