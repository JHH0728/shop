import { filterProducts } from "./search.js";
import {
  addItem,
  MAX_QTY,
  MIN_QTY,
  removeItem,
  summarize,
} from "./cart.js";
import { loadCart, saveCart } from "./storage.js";

const productList = document.querySelector("#products");
const productMessage = document.querySelector("#message");
const productCount = document.querySelector("#count");
const searchInput = document.querySelector("#search");
const resetButton = document.querySelector("#reset");
const cartList = document.querySelector("#cart");
const cartSummary = document.querySelector("#summary");
const state = { cart: [] };
const wonFormatter = new Intl.NumberFormat("ko-KR");

function createProductCard(product, onAdd) {
  const card = document.createElement("li");
  card.className = "product-card";

  const visual = document.createElement("div");
  visual.className = "product-visual";

  const image = document.createElement("img");
  image.className = "product-image";
  image.src = product.image;
  image.alt = product.name;
  visual.append(image);

  const info = document.createElement("div");
  info.className = "product-info";

  const name = document.createElement("h3");
  name.className = "product-name";
  name.textContent = product.name;

  const price = document.createElement("p");
  price.className = "product-price";
  price.textContent = `${wonFormatter.format(product.price)}원`;

  const addButton = document.createElement("button");
  addButton.className = "product-add-button";
  addButton.type = "button";
  addButton.textContent = `${product.name} 담기`;
  addButton.addEventListener("click", onAdd);

  info.append(name, price);
  card.append(visual, info, addButton);
  return card;
}

function renderProducts(products, addProduct) {
  const cards = products.map((product) =>
    createProductCard(product, () => addProduct(product.id))
  );
  productList.replaceChildren(...cards);
  productCount.textContent = `상품 ${products.length}개`;
}

function renderCart(products, update) {
  const totals = summarize(state.cart, products);
  cartSummary.textContent = `소계 ${wonFormatter.format(totals.subtotal)}원 · 배송비 ${wonFormatter.format(totals.shipping)}원 · 합계 ${wonFormatter.format(totals.payable)}원`;

  if (state.cart.length === 0) {
    const emptyMessage = document.createElement("li");
    emptyMessage.textContent = "장바구니가 비어 있습니다.";
    cartList.replaceChildren(emptyMessage);
    return;
  }

  const rows = state.cart.map((item) => {
    const product = products.find((candidate) => candidate.id === item.productId);
    if (!product) {
      throw new Error(`장바구니 상품을 찾을 수 없습니다: ${item.productId}`);
    }

    const row = document.createElement("li");
    const productDetails = document.createElement("span");
    productDetails.textContent = `${product.name} - ${wonFormatter.format(product.price)}원`;

    const quantityId = `cart-quantity-${product.id}`;
    const quantityLabel = document.createElement("label");
    quantityLabel.htmlFor = quantityId;
    quantityLabel.textContent = `${product.name} 수량`;

    const quantityInput = document.createElement("input");
    quantityInput.id = quantityId;
    quantityInput.type = "number";
    quantityInput.min = String(MIN_QTY);
    quantityInput.max = String(MAX_QTY);
    quantityInput.step = "1";
    quantityInput.value = String(item.quantity);
    quantityInput.addEventListener("change", () => {
      update(() => {
        const cartItem = state.cart.find((candidate) => candidate.productId === item.productId);
        cartItem.quantity = parseInt(quantityInput.value, 10);
        return state.cart;
      });
    });

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.textContent = "X";
    removeButton.setAttribute("aria-label", `${product.name} 삭제`);
    removeButton.addEventListener("click", () => {
      update(() => removeItem(state.cart, item.productId));
    });

    row.append(productDetails, quantityLabel, quantityInput, removeButton);
    return row;
  });

  cartList.replaceChildren(...rows);
}

async function showProducts() {
  try {
    const response = await fetch("./products.json");
    if (!response.ok) {
      throw new Error(`상품 데이터를 불러오지 못했습니다. (HTTP ${response.status})`);
    }

    const products = await response.json();
    if (!Array.isArray(products)) {
      productMessage.classList.add("is-error");
      productMessage.textContent = "상품 데이터 형식이 올바르지 않습니다.";
      return;
    }

    const originalProducts = products.filter((product) =>
      product !== null
      && typeof product === "object"
      && Number.isInteger(product.price)
      && product.price >= 0
    );
    const restoredCart = loadCart(localStorage, originalProducts);
    state.cart = restoredCart.cart;

    function update(change) {
      try {
        state.cart = change();
        saveCart(localStorage, state.cart);
      } catch (error) {
        productMessage.classList.add("is-error");
        productMessage.textContent = error instanceof RangeError
          ? `${error.message} (${MIN_QTY}~${MAX_QTY} 사이의 정수만 입력할 수 있습니다)`
          : error instanceof Error
            ? error.message
            : "장바구니를 업데이트하지 못했습니다.";
        console.error("장바구니를 업데이트하는 중 문제가 발생했습니다.", error);
        renderCart(originalProducts, update);
        return;
      }

      productMessage.classList.remove("is-error");
      productMessage.textContent = "";
      renderCart(originalProducts, update);
    }

    function addProduct(productId) {
      update(() => addItem(state.cart, productId, 1));
    }

    searchInput.addEventListener("input", () => {
      const filteredProducts = filterProducts(originalProducts, searchInput.value);
      renderProducts(filteredProducts, addProduct);
      productMessage.classList.remove("is-error");
      productMessage.textContent = filteredProducts.length === 0
        ? "검색 결과가 없습니다. 검색 초기화를 눌러 전체 상품을 보세요."
        : "";
    });

    resetButton.addEventListener("click", () => {
      searchInput.value = "";
      productMessage.classList.remove("is-error");
      productMessage.textContent = "";
      renderProducts(originalProducts, addProduct);
    });

    renderCart(originalProducts, update);
    renderProducts(originalProducts, addProduct);

    if (originalProducts.length === 0) {
      productMessage.classList.remove("is-error");
      productMessage.textContent = restoredCart.warning || "등록된 상품이 없습니다.";
      return;
    }

    productMessage.classList.remove("is-error");
    productMessage.textContent = restoredCart.warning || "";
  } catch (error) {
    productMessage.classList.add("is-error");
    productMessage.textContent = error instanceof Error
      ? error.message
      : "상품 데이터를 불러오지 못했습니다.";
    console.error("상품 데이터를 불러오는 중 문제가 발생했습니다.", error);
  }
}

renderCart([]);
showProducts();
