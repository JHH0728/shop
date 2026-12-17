import { filterProducts } from "./search.js";
import {
  filterProductsByCategory,
  productCategories,
} from "./product-categories.js";
import {
  addItem,
  MAX_QTY,
  MIN_QTY,
  removeItem,
  setQuantity,
  summarize,
} from "./cart.js";
import { clearCart, loadCart, saveCart } from "./storage.js";

const productList = document.querySelector("#products");
const productMessage = document.querySelector("#message");
const productCount = document.querySelector("#count");
const searchInput = document.querySelector("#search");
const resetButton = document.querySelector("#reset");
const categoryFilters = document.querySelector("#category-filters");
const cartList = document.querySelector("#cart");
const cartSummary = document.querySelector("#summary");
const cartSection = document.querySelector("#cart-section");
const memberWelcome = document.querySelector("#member-welcome");
const loginLink = document.querySelector("#login-link");
const logoutButton = document.querySelector("#logout-button");
const bannerSlidesContainer = document.querySelector(".banner-slides");
const bannerToggle = document.querySelector(".banner-toggle");
const state = { cart: [] };
const wonFormatter = new Intl.NumberFormat("ko-KR");
let isLoggedIn = false;

function renderMemberControls() {
  const nickname = sessionStorage.getItem("baram-member-nickname");
  isLoggedIn = Boolean(nickname);

  memberWelcome.hidden = !isLoggedIn;
  loginLink.hidden = isLoggedIn;
  logoutButton.hidden = !isLoggedIn;
  cartSection.hidden = !isLoggedIn;
  memberWelcome.textContent = isLoggedIn ? `${nickname}님 환영합니다` : "";
}

renderMemberControls();
logoutButton.addEventListener("click", () => {
  try {
    clearCart(localStorage);
    sessionStorage.removeItem("baram-member-nickname");
  } catch (error) {
    console.error("로그아웃 중 장바구니 정보를 초기화하지 못했습니다.", error);
    window.alert("장바구니 정보를 초기화하지 못해 로그아웃을 완료하지 못했습니다.");
    return;
  }

  window.location.reload();
});

let bannerSlides = [...bannerSlidesContainer.querySelectorAll(".banner-slide")];
let activeBannerSlide = 0;
let bannerTimer = null;

function renderBanner(products) {
  const timerWasRunning = bannerTimer !== null;
  if (timerWasRunning) {
    window.clearInterval(bannerTimer);
    bannerTimer = null;
  }

  bannerSlides = products.slice(0, 3).map((product, index, slides) => {
    const slide = document.createElement("figure");
    slide.className = index === 0 ? "banner-slide is-active" : "banner-slide";
    slide.setAttribute("aria-label", `${index + 1} / ${slides.length}`);
    slide.setAttribute("aria-roledescription", "slide");
    slide.setAttribute("aria-hidden", String(index !== 0));

    const image = document.createElement("img");
    image.src = `./${product.image}`;
    image.alt = `${product.name} 상품 이미지`;

    const caption = document.createElement("figcaption");
    const name = document.createElement("h2");
    name.textContent = product.name;
    const description = document.createElement("p");
    description.textContent = product.description;
    caption.append(name, description);
    slide.append(image, caption);
    return slide;
  });

  bannerSlidesContainer.replaceChildren(...bannerSlides);
  bannerToggle.hidden = bannerSlides.length < 2;
  activeBannerSlide = 0;

  if (bannerSlides.length > 1 && timerWasRunning) {
    startBannerTimer();
  }
}

function showBannerSlide(index) {
  bannerSlides[activeBannerSlide].classList.remove("is-active");
  bannerSlides[activeBannerSlide].setAttribute("aria-hidden", "true");
  activeBannerSlide = index;
  bannerSlides[activeBannerSlide].classList.add("is-active");
  bannerSlides[activeBannerSlide].setAttribute("aria-hidden", "false");
}

function startBannerTimer() {
  bannerTimer = window.setInterval(() => {
    showBannerSlide((activeBannerSlide + 1) % bannerSlides.length);
  }, 8000);
}

if (bannerSlides.length > 1) {
  startBannerTimer();
}

bannerToggle.addEventListener("click", () => {
  if (bannerSlides.length < 2) {
    return;
  }

  if (bannerTimer === null) {
    startBannerTimer();
    bannerToggle.textContent = "Ⅱ";
    bannerToggle.setAttribute("aria-label", "배너 자동 전환 일시정지");
    bannerToggle.setAttribute("aria-pressed", "false");
    return;
  }

  window.clearInterval(bannerTimer);
  bannerTimer = null;
  bannerToggle.textContent = "▶";
  bannerToggle.setAttribute("aria-label", "배너 자동 전환 다시 시작");
  bannerToggle.setAttribute("aria-pressed", "true");
});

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

  info.append(name, price);
  card.append(visual, info);
  if (isLoggedIn) {
    const addButton = document.createElement("button");
    addButton.className = "product-add-button";
    addButton.type = "button";
    addButton.textContent = `${product.name} 담기`;
    addButton.addEventListener("click", onAdd);
    card.append(addButton);
  }
  return card;
}

function renderProducts(products, addProduct) {
  const cards = products.map((product) =>
    createProductCard(product, () => addProduct(product.id))
  );
  productList.replaceChildren(...cards);
  productCount.textContent = `상품 ${products.length}개`;
}

function renderCategoryFilters(products, onSelect) {
  const buttons = productCategories.map((category) => {
    const button = document.createElement("button");
    button.className = "category-filter";
    button.type = "button";
    button.dataset.category = category.id;
    button.setAttribute("aria-pressed", "false");

    const name = document.createElement("span");
    name.textContent = category.name;
    const count = document.createElement("span");
    count.className = "category-filter-count";
    count.textContent = `${filterProductsByCategory(products, category.id).length}개`;
    button.append(name, count);
    button.addEventListener("click", () => onSelect(category.id));
    return button;
  });

  categoryFilters.replaceChildren(...buttons);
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
    row.className = "cart-item";

    const productSummary = document.createElement("div");
    productSummary.className = "cart-product-summary";

    const productImage = document.createElement("img");
    productImage.className = "cart-product-image";
    productImage.src = product.image;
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
    quantityInput.addEventListener("change", () => {
      update(() => setQuantity(state.cart, item.productId, Number(quantityInput.value)));
    });

    const quantityControl = document.createElement("div");
    quantityControl.className = "cart-quantity-control";
    quantityControl.append(quantityLabel, quantityInput);

    const removeButton = document.createElement("button");
    removeButton.className = "cart-remove-button";
    removeButton.type = "button";
    removeButton.textContent = "삭제";
    removeButton.setAttribute("aria-label", `${product.name} 삭제`);
    removeButton.addEventListener("click", () => {
      update(() => removeItem(state.cart, item.productId));
    });

    row.append(productSummary, quantityControl, removeButton);
    return row;
  });

  cartList.replaceChildren(...rows);
}

async function showProducts() {
  try {
    const response = await fetch("/api/products");
    if (!response.ok) {
      throw new Error(`상품 데이터를 불러오지 못했습니다. (HTTP ${response.status})`);
    }

    const products = await response.json();
    if (!Array.isArray(products) || !products.every((product) =>
      product !== null
      && typeof product === "object"
      && typeof product.id === "string"
      && typeof product.name === "string"
      && typeof product.description === "string"
      && Number.isSafeInteger(product.price)
      && product.price >= 0
      && typeof product.image === "string"
    )) {
      throw new Error("상품 데이터 형식이 올바르지 않습니다.");
    }

    const originalProducts = products;
    renderBanner(originalProducts);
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

    let selectedCategory = null;

    function updateProductView() {
      const categorizedProducts = selectedCategory === null
        ? []
        : filterProductsByCategory(originalProducts, selectedCategory);
      const filteredProducts = filterProducts(categorizedProducts, searchInput.value);
      renderProducts(filteredProducts, addProduct);
      productMessage.classList.remove("is-error");
      productMessage.textContent = selectedCategory === null
        ? "분류 버튼을 눌러 상품을 확인해 주세요."
        : filteredProducts.length === 0
          ? "검색 결과가 없습니다. 검색어나 분류를 바꿔 보세요."
          : "";
    }

    renderCategoryFilters(originalProducts, (categoryId) => {
      selectedCategory = categoryId;
      for (const button of categoryFilters.querySelectorAll(".category-filter")) {
        button.setAttribute(
          "aria-pressed",
          String(button.dataset.category === selectedCategory)
        );
      }
      updateProductView();
    });

    searchInput.addEventListener("input", updateProductView);

    resetButton.addEventListener("click", () => {
      searchInput.value = "";
      selectedCategory = null;
      for (const button of categoryFilters.querySelectorAll(".category-filter")) {
        button.setAttribute("aria-pressed", "false");
      }
      updateProductView();
    });

    renderCart(originalProducts, update);
    updateProductView();

    if (originalProducts.length === 0) {
      productMessage.classList.remove("is-error");
      productMessage.textContent = restoredCart.warning || "등록된 상품이 없습니다.";
      return;
    }

    if (restoredCart.warning) {
      productMessage.classList.remove("is-error");
      productMessage.textContent = restoredCart.warning;
    }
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
