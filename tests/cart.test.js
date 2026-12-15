// tests/cart.test.mjs : 장바구니와 가격 계산 테스트  
import test from 'node:test';  
import assert from 'node:assert/strict';  
import { addItem, setQuantity, removeItem } from '../cart.js';

test('같은 상품을 다시 담으면 수량이 더해짐', () => {  
  let cart = addItem([], 'P01', 1);  
  cart = addItem(cart, 'P01', 1);  
  assert.deepEqual(cart, [{ productId: 'P01', quantity: 2 }]);  
});

test('잘못된 수량 변경은 기존 장바구니를 바꾸지 않음', () => {  
  const cart = [{ productId: 'P01', quantity: 2 }];  
  assert.throws(() => setQuantity(cart, 'P01', -1), RangeError);   // 거절되어야 함  
  assert.deepEqual(cart, [{ productId: 'P01', quantity: 2 }]);     // 원래 그대로  
});

test('삭제하면 빈 장바구니', () => {  
  assert.deepEqual(removeItem([{ productId: 'P01', quantity: 2 }], 'P01'), []);  
});