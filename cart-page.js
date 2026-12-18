import {
  clampQuantity,
  MAX_QTY,
  MIN_QTY,
  summarize,
} from "./cart.js";

const cartTitle = document.querySelector("#cart-title");
const logoutButton = document.querySelector("#logout-button");
const cartMessage = document.querySelector("#cart-message");
const cartSection = document.querySelector("#cart-section");
const cartList = document.querySelector("#cart");
const cartSummary = document.querySelector("#summary");
const state = { cart: [], products: [] };
const wonFormatter = new Intl.NumberFormat("ko-KR");

function renderMemberControls(nickname) {
  const isLoggedIn = Boolean(nickname);
  logoutButton.hidden = !isLoggedIn;
  cartTitle.textContent = isLoggedIn ? `${nickname}님의 장바구니` : "장바구니";
  cartSection.hidden = !isLoggedIn;
}

renderMemberControls(null);

logoutButton.addEventListener("click", () => {
  logoutButton.disabled = true;
  fetch("/api/logout", { method: "POST" })
    .then((response) => {
      if (!response.ok) {
        throw new Error(`로그아웃을 완료하지 못했습니다. (HTTP ${response.status})`);
      }
      window.location.assign("./index.html");
    })
    .catch((error) => {
      logoutButton.disabled = false;
      console.error("로그아웃 요청을 처리하지 못했습니다.", error);
      window.alert(error instanceof Error ? error.message : "로그아웃을 완료하지 못했습니다.");
    });
});

function renderCart() {
  const products = state.products;
  const totals = summarize(state.cart, products);
  cartSummary.textContent = `소계 ${wonFormatter.format(totals.subtotal)}원 · 배송비 ${wonFormatter.format(totals.shipping)}원 · 합계 ${wonFormatter.format(totals.payable)}원`;

  if (state.cart.length === 0) {
    const emptyMessage = document.createElement("li");
    emptyMessage.className = "cart-empty";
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
    row.className = "cart-item";

    const productSummary = document.createElement("div");
    productSummary.className = "cart-product-summary";

    const productImage = document.createElement("img");
    productImage.className = "cart-product-image";
    productImage.src = `./${product.image}`;
    productImage.alt = `${product.name} 상품 이미지`;

    const productDetails = document.createElement("div");
    productDetails.className = "cart-product-details";
    const productName = document.createElement("span");
    productName.className = "cart-product-name";
    productName.textContent = product.name;
    const productPrice = document.createElement("span");
    productPrice.className = "cart-product-price";
    productPrice.textContent = `${wonFormatter.format(product.price)}원`;
    productDetails.append(productName, productPrice);
    productSummary.append(productImage, productDetails);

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
    const decreaseButton = document.createElement("button");
    decreaseButton.className = "cart-quantity-button";
    decreaseButton.type = "button";
    decreaseButton.textContent = "−";
    decreaseButton.disabled = item.quantity <= MIN_QTY;
    decreaseButton.setAttribute("aria-label", `${product.name} 수량 줄이기`);

    const increaseButton = document.createElement("button");
    increaseButton.className = "cart-quantity-button";
    increaseButton.type = "button";
    increaseButton.textContent = "+";
    increaseButton.disabled = item.quantity >= MAX_QTY;
    increaseButton.setAttribute("aria-label", `${product.name} 수량 늘리기`);

    const saveQuantity = (quantity) => {
      decreaseButton.disabled = true;
      increaseButton.disabled = true;
      quantityInput.disabled = true;
      updateCart("PUT", "/api/bag/items", {
        productId: item.productId,
        quantity,
      });
    };

    quantityInput.addEventListener("change", () => {
      const quantity = clampQuantity(Number(quantityInput.value));
      quantityInput.value = String(quantity);
      saveQuantity(quantity);
    });
    decreaseButton.addEventListener("click", () => {
      saveQuantity(item.quantity - 1);
    });
    increaseButton.addEventListener("click", () => {
      saveQuantity(item.quantity + 1);
    });

    const quantityControl = document.createElement("div");
    quantityControl.className = "cart-quantity-control";
    quantityControl.append(quantityLabel, decreaseButton, quantityInput, increaseButton);

    const lineTotal = document.createElement("span");
    lineTotal.className = "cart-line-total";
    lineTotal.textContent = `${wonFormatter.format(product.price * item.quantity)}원`;
    lineTotal.setAttribute("aria-label", `${product.name} 총액`);

    const removeButton = document.createElement("button");
    removeButton.className = "cart-remove-button";
    removeButton.type = "button";
    removeButton.textContent = "삭제";
    removeButton.setAttribute("aria-label", `${product.name} 삭제`);
    removeButton.addEventListener("click", () => {
      updateCart("DELETE", `/api/bag/items/${encodeURIComponent(item.productId)}`);
    });

    row.append(productSummary, quantityControl, lineTotal, removeButton);
    return row;
  });

  cartList.replaceChildren(...rows);
}

async function updateCart(method, url, body) {
  try {
    const response = await fetch(url, {
      method,
      ...(body ? {
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      } : {}),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error ?? `장바구니를 업데이트하지 못했습니다. (HTTP ${response.status})`);
    }
    if (!Array.isArray(result.items)) {
      throw new Error("장바구니 응답 형식이 올바르지 않습니다.");
    }

    state.products = result.items;
    state.cart = result.items.map(({ id, quantity }) => ({
      productId: id,
      quantity,
    }));
  } catch (error) {
    cartMessage.classList.add("is-error");
    cartMessage.textContent = error instanceof Error
      ? error.message
      : "장바구니를 업데이트하지 못했습니다.";
    console.error("장바구니를 업데이트하는 중 문제가 발생했습니다.", error);
    renderCart();
    return;
  }

  cartMessage.classList.remove("is-error");
  cartMessage.textContent = "";
  renderCart();
}

async function showCart() {
  try {
    const sessionResponse = await fetch("/api/session");
    if (sessionResponse.status === 401) {
      cartMessage.textContent = "장바구니를 확인하려면 로그인해 주세요.";
      return;
    }
    if (!sessionResponse.ok) {
      throw new Error(`로그인 정보를 확인하지 못했습니다. (HTTP ${sessionResponse.status})`);
    }

    const member = await sessionResponse.json();
    if (typeof member.nickname !== "string" || member.nickname.trim() === "") {
      throw new Error("로그인 정보 형식이 올바르지 않습니다.");
    }
    renderMemberControls(member.nickname);

    const response = await fetch("/api/bag");
    if (!response.ok) {
      throw new Error(`장바구니를 불러오지 못했습니다. (HTTP ${response.status})`);
    }

    const result = await response.json();
    if (!Array.isArray(result.items) || !result.items.every((product) =>
      product !== null
      && typeof product === "object"
      && typeof product.id === "string"
      && typeof product.name === "string"
      && typeof product.price === "number"
      && Number.isSafeInteger(product.price)
      && product.price >= 0
      && typeof product.image === "string"
      && Number.isInteger(product.quantity)
      && product.quantity >= MIN_QTY
      && product.quantity <= MAX_QTY
    )) {
      throw new Error("장바구니 데이터 형식이 올바르지 않습니다.");
    }

    state.products = result.items;
    state.cart = result.items.map(({ id, quantity }) => ({
      productId: id,
      quantity,
    }));
    renderCart();
  } catch (error) {
    cartMessage.classList.add("is-error");
    cartMessage.textContent = error instanceof Error
      ? error.message
      : "장바구니를 불러오지 못했습니다.";
    console.error("장바구니를 불러오는 중 문제가 발생했습니다.", error);
  }
}

showCart();
