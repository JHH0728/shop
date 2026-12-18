import test from "node:test";
import assert from "node:assert/strict";
import { clearCart, loadCart, saveCart, STORAGE_KEY } from "../storage.js";

const products = [
  { id: "P01", name: "머그컵", price: 12000 },
  { id: "P02", name: "에코백", price: 18000 },
  { id: "P03", name: "노트", price: 5000 },
];

function createFakeStorage() {
  let storedValue = null;

  return {
    getItem(key) {
      return key === STORAGE_KEY ? storedValue : null;
    },
    setItem(key, value) {
      if (key === STORAGE_KEY) {
        storedValue = String(value);
      }
    },
    removeItem(key) {
      if (key === STORAGE_KEY) {
        storedValue = null;
      }
    },
  };
}

test("저장한 장바구니를 그대로 복원", () => {
  const fakeStorage = createFakeStorage();
  saveCart(fakeStorage, [{ productId: "P01", quantity: 2 }]);

  assert.deepEqual(loadCart(fakeStorage, products), {
    cart: [{ productId: "P01", quantity: 2 }],
    warning: null,
  });
});

test("저장값이 없으면 빈 장바구니", () => {
  const fakeStorage = createFakeStorage();

  assert.deepEqual(loadCart(fakeStorage, products), {
    cart: [],
    warning: null,
  });
});

test("clearCart는 저장된 장바구니를 비움", () => {
  const fakeStorage = createFakeStorage();
  saveCart(fakeStorage, [{ productId: "P01", quantity: 2 }]);

  clearCart(fakeStorage);

  assert.deepEqual(loadCart(fakeStorage, products), {
    cart: [],
    warning: null,
  });
});

test("깨진 JSON은 빈 장바구니로 복구", () => {
  const fakeStorage = createFakeStorage();
  fakeStorage.setItem(STORAGE_KEY, '[{"productId":');

  assert.deepEqual(loadCart(fakeStorage, products).cart, []);
});

test("배열이 아니면 빈 장바구니로 복구", () => {
  const fakeStorage = createFakeStorage();
  fakeStorage.setItem(STORAGE_KEY, '{"total":1}');

  assert.deepEqual(loadCart(fakeStorage, products).cart, []);
});

test("없는 상품 ID와 잘못된 수량만 빼고 복원", () => {
  const fakeStorage = createFakeStorage();
  saveCart(fakeStorage, [
    { productId: "P01", quantity: 2 },
    { productId: "P99", quantity: 1 },
    { productId: "P02", quantity: -5 },
  ]);

  assert.deepEqual(loadCart(fakeStorage, products), {
    cart: [{ productId: "P01", quantity: 2 }],
    warning: "일부 항목이 올바르지 않아 제외했습니다.",
  });
});
