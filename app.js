import { filterProducts } from "./search.js";
import {
  filterProductsByCategory,
  productCategories,
} from "./product-categories.js";
import {
  MAX_QTY,
  MIN_QTY,
} from "./cart.js";

const productList = document.querySelector("#products");
const productMessage = document.querySelector("#message");
const productCount = document.querySelector("#count");
const productSection = document.querySelector("#product-section");
const searchInput = document.querySelector("#search");
const resetButton = document.querySelector("#reset");
const categoryFilters = document.querySelector("#category-filters");
const categoryCarousel = document.querySelector("#category-carousel");
const categoryCarouselTrack = document.querySelector("#category-carousel-track");
const categoryCarouselPrevious = document.querySelector("#category-carousel-previous");
const categoryCarouselNext = document.querySelector("#category-carousel-next");
const categoryCarouselPagination = document.querySelector("#category-carousel-pagination");
const categoryCarouselStatus = document.querySelector("#category-carousel-status");
const memberWelcome = document.querySelector("#member-welcome");
const cartLink = document.querySelector("#cart-link");
const loginLink = document.querySelector("#login-link");
const signupLink = document.querySelector("#signup-link");
const logoutButton = document.querySelector("#logout-button");
const bannerSlidesContainer = document.querySelector(".banner-slides");
const bannerToggle = document.querySelector(".banner-toggle");
const wonFormatter = new Intl.NumberFormat("ko-KR");
let isLoggedIn = false;
let categoryCarouselSlides = [];
let categoryCarouselDots = [];
let categoryCarouselQuantityResetters = [];
let activeCategorySlide = 0;
let categoryDetailOpen = false;

function renderMemberControls(nickname) {
  isLoggedIn = Boolean(nickname);

  memberWelcome.hidden = !isLoggedIn;
  cartLink.hidden = !isLoggedIn;
  loginLink.hidden = isLoggedIn;
  signupLink.hidden = isLoggedIn;
  logoutButton.hidden = !isLoggedIn;
  memberWelcome.textContent = isLoggedIn ? `${nickname}님 환영합니다` : "";
}

renderMemberControls(null);
logoutButton.addEventListener("click", () => {
  logoutButton.disabled = true;
  fetch("/api/logout", { method: "POST" })
    .then((response) => {
      if (!response.ok) {
        throw new Error(`로그아웃을 완료하지 못했습니다. (HTTP ${response.status})`);
      }
      window.location.reload();
    })
    .catch((error) => {
      logoutButton.disabled = false;
      console.error("로그아웃 요청을 처리하지 못했습니다.", error);
      window.alert(error instanceof Error ? error.message : "로그아웃을 완료하지 못했습니다.");
    });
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

  bannerSlides = products.map((product, index, slides) => {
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
  }, 3000);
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
    createProductCard(product, async () => {
      if (await addProduct(product.id)) {
        productMessage.classList.remove("is-error");
        productMessage.textContent = "선택한 수량을 장바구니에 담았습니다.";
      }
    })
  );
  productList.replaceChildren(...cards);
  productCount.textContent = `상품 ${products.length}개`;
}

function updateCategoryCarouselPosition() {
  categoryCarouselSlides.forEach((slide, index) => {
    const slideCount = categoryCarouselSlides.length;
    let position = index - activeCategorySlide;
    if (slideCount > 1) {
      if (position > slideCount / 2) {
        position -= slideCount;
      } else if (position < -slideCount / 2) {
        position += slideCount;
      }
    }
    slide.classList.toggle("is-active", position === 0);
    slide.classList.toggle("is-previous", position === -1);
    slide.classList.toggle("is-next", position === 1);
    slide.classList.toggle("is-detail", categoryDetailOpen && position === 0);
    slide.setAttribute("aria-hidden", String(position !== 0));
    slide.setAttribute("aria-label", `${index + 1} / ${categoryCarouselSlides.length}`);
  });

  categoryCarouselDots.forEach((dot, index) => {
    dot.setAttribute("aria-current", String(index === activeCategorySlide));
  });

  categoryCarouselPrevious.disabled = categoryCarouselSlides.length < 2;
  categoryCarouselNext.disabled = categoryCarouselSlides.length < 2;
  categoryCarouselStatus.textContent = categoryCarouselSlides.length > 0
    ? `${activeCategorySlide + 1} / ${categoryCarouselSlides.length}: ${categoryCarouselSlides[activeCategorySlide].dataset.productName}`
    : "";
}

function resetCategoryCarouselQuantities() {
  categoryCarouselQuantityResetters.forEach((resetQuantity) => resetQuantity());
}

function renderCategoryCarousel(products, onBuy) {
  categoryCarouselQuantityResetters = [];
  categoryCarouselSlides = products.map((product, index) => {
    const slide = document.createElement("figure");
    slide.className = "category-carousel-slide";
    slide.setAttribute("aria-roledescription", "slide");
    slide.dataset.productName = product.name;
    slide.tabIndex = 0;
    slide.setAttribute("role", "group");
    slide.setAttribute("aria-label", `${product.name} 상품 상세 보기`);

    const image = document.createElement("img");
    image.src = `./${product.image}`;
    image.alt = `${product.name} 상품 이미지`;

    const caption = document.createElement("figcaption");
    const name = document.createElement("h3");
    name.textContent = product.name;
    const price = document.createElement("p");
    price.className = "category-carousel-price";
    price.textContent = `${wonFormatter.format(product.price)}원`;
    const description = document.createElement("p");
    description.className = "category-carousel-description";
    description.textContent = product.description;
    caption.append(name, price, description);

    const quantityControls = document.createElement("div");
    quantityControls.className = "category-product-controls";

    const quantityRow = document.createElement("div");
    quantityRow.className = "category-product-quantity";

    const decreaseButton = document.createElement("button");
    decreaseButton.className = "category-quantity-button";
    decreaseButton.type = "button";
    decreaseButton.textContent = "−";
    decreaseButton.setAttribute("aria-label", `${product.name} 수량 줄이기`);

    const quantityDisplay = document.createElement("output");
    quantityDisplay.className = "category-quantity-value";
    quantityDisplay.setAttribute("aria-live", "polite");
    quantityDisplay.textContent = "1";

    const increaseButton = document.createElement("button");
    increaseButton.className = "category-quantity-button";
    increaseButton.type = "button";
    increaseButton.textContent = "+";
    increaseButton.setAttribute("aria-label", `${product.name} 수량 늘리기`);

    let quantity = 1;
    const updateQuantity = (nextQuantity) => {
      quantity = nextQuantity;
      quantityDisplay.textContent = String(quantity);
      decreaseButton.disabled = quantity <= MIN_QTY;
      increaseButton.disabled = quantity >= MAX_QTY;
    };

    categoryCarouselQuantityResetters.push(() => updateQuantity(MIN_QTY));
    updateQuantity(MIN_QTY);
    decreaseButton.addEventListener("click", (event) => {
      event.stopPropagation();
      updateQuantity(quantity - 1);
    });
    increaseButton.addEventListener("click", (event) => {
      event.stopPropagation();
      updateQuantity(quantity + 1);
    });
    quantityRow.append(decreaseButton, quantityDisplay, increaseButton);

    const productActions = document.createElement("div");
    productActions.className = "category-product-actions";

    const cartButton = document.createElement("button");
    cartButton.className = "category-cart-button";
    cartButton.type = "button";
    cartButton.textContent = "장바구니";
    cartButton.setAttribute("aria-label", `${product.name} 장바구니에 담기`);
    const cartMessage = document.createElement("span");
    cartMessage.className = "category-cart-message";
    cartMessage.setAttribute("role", "status");
    cartMessage.setAttribute("aria-live", "polite");
    let cartMessageTimer = null;

    cartButton.addEventListener("click", async (event) => {
      event.stopPropagation();
      if (cartMessageTimer !== null) {
        window.clearTimeout(cartMessageTimer);
        cartMessageTimer = null;
      }
      cartMessage.textContent = "";

      const added = await onBuy(product.id, quantity);
      if (!added) {
        return;
      }

      if (cartMessageTimer !== null) {
        window.clearTimeout(cartMessageTimer);
      }
      cartMessage.textContent = "선택한 수량을 장바구니에 담았습니다.";
      cartMessageTimer = window.setTimeout(() => {
        cartMessage.textContent = "";
        cartMessageTimer = null;
      }, 3000);
    });

    productActions.append(cartButton, cartMessage);
    quantityControls.append(quantityRow, productActions);
    caption.append(quantityControls);
    slide.append(image, caption);

    slide.addEventListener("click", () => {
      if (index === activeCategorySlide) {
        categoryDetailOpen = !categoryDetailOpen;
      } else {
        resetCategoryCarouselQuantities();
        activeCategorySlide = index;
        categoryDetailOpen = true;
      }
      updateCategoryCarouselPosition();
    });
    slide.addEventListener("keydown", (event) => {
      if (event.target !== slide) return;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        if (index === activeCategorySlide) {
          categoryDetailOpen = !categoryDetailOpen;
        } else {
          resetCategoryCarouselQuantities();
          activeCategorySlide = index;
          categoryDetailOpen = true;
        }
        updateCategoryCarouselPosition();
      }
    });
    return slide;
  });

  categoryCarouselDots = products.map((product, index) => {
    const dot = document.createElement("button");
    dot.className = "category-carousel-dot";
    dot.type = "button";
    dot.setAttribute("aria-label", `${index + 1}번 상품: ${product.name}`);
    dot.addEventListener("click", () => {
      if (index !== activeCategorySlide) {
        resetCategoryCarouselQuantities();
      }
      activeCategorySlide = index;
      categoryDetailOpen = true;
      updateCategoryCarouselPosition();
    });
    return dot;
  });

  categoryCarouselTrack.replaceChildren(...categoryCarouselSlides);
  categoryCarouselPagination.replaceChildren(...categoryCarouselDots);
  categoryCarouselPagination.hidden = products.length < 2;
  categoryCarousel.hidden = products.length === 0;
  activeCategorySlide = 0;
  categoryDetailOpen = false;
  updateCategoryCarouselPosition();
}

categoryCarouselPrevious.addEventListener("click", () => {
  if (categoryCarouselSlides.length < 2) return;
  resetCategoryCarouselQuantities();
  activeCategorySlide =
    (activeCategorySlide - 1 + categoryCarouselSlides.length)
    % categoryCarouselSlides.length;
  categoryDetailOpen = false;
  updateCategoryCarouselPosition();
});

categoryCarouselNext.addEventListener("click", () => {
  if (categoryCarouselSlides.length < 2) return;
  resetCategoryCarouselQuantities();
  activeCategorySlide =
    (activeCategorySlide + 1) % categoryCarouselSlides.length;
  categoryDetailOpen = false;
  updateCategoryCarouselPosition();
});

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

    const sessionResponse = await fetch("/api/session");
    if (sessionResponse.status === 401) {
      renderMemberControls(null);
    } else {
      if (!sessionResponse.ok) {
        throw new Error(`로그인 정보를 확인하지 못했습니다. (HTTP ${sessionResponse.status})`);
      }
      const member = await sessionResponse.json();
      if (typeof member.nickname !== "string" || member.nickname.trim() === "") {
        throw new Error("로그인 정보 형식이 올바르지 않습니다.");
      }
      renderMemberControls(member.nickname);
    }

    const originalProducts = products;
    renderBanner(originalProducts);
    async function addProduct(productId, quantity = 1) {
      try {
        const response = await fetch("/api/bag/items", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ productId, quantity }),
        });
        const result = await response.json();
        if (!response.ok) {
          throw new Error(result.error ?? `장바구니에 담지 못했습니다. (HTTP ${response.status})`);
        }

        return true;
      } catch (error) {
        productMessage.classList.add("is-error");
        productMessage.textContent = error instanceof Error
          ? error.message
          : "장바구니에 담지 못했습니다.";
        console.error("장바구니에 상품을 담지 못했습니다.", error);
        return false;
      }
    }

    let selectedCategory = null;
    let searchScrollTimer = null;

    function clearSelectedCategory() {
      selectedCategory = null;
      for (const button of categoryFilters.querySelectorAll(".category-filter")) {
        button.setAttribute("aria-pressed", "false");
      }
    }

    function scrollToProductSection() {
      const targetTop = productSection.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" });
    }

    function updateProductView() {
      const hasSearchTerm = searchInput.value.trim().length > 0;
      const categorizedProducts = selectedCategory === null
        ? hasSearchTerm ? originalProducts : []
        : filterProductsByCategory(originalProducts, selectedCategory);
      const filteredProducts = filterProducts(categorizedProducts, searchInput.value);
      const shouldShowCarousel = selectedCategory !== null || hasSearchTerm;
      renderProducts(filteredProducts, addProduct);
      productList.hidden = shouldShowCarousel;
      categoryCarousel.hidden = !shouldShowCarousel || filteredProducts.length === 0;
      if (shouldShowCarousel) {
        renderCategoryCarousel(filteredProducts, async (productId, quantity) => {
          if (!isLoggedIn) {
            productMessage.classList.remove("is-error");
            productMessage.textContent = "장바구니는 로그인 후 이용할 수 있습니다.";
            return;
          }

          return addProduct(productId, quantity);
        });
      } else {
        categoryCarouselTrack.replaceChildren();
        categoryCarouselPagination.replaceChildren();
        categoryCarouselSlides = [];
        categoryCarouselDots = [];
        categoryCarouselQuantityResetters = [];
      }
      productMessage.classList.remove("is-error");
      productMessage.textContent = selectedCategory === null
        && !hasSearchTerm
        ? "분류 버튼을 누르거나 상품명을 검색해 주세요."
        : filteredProducts.length === 0
          ? "검색 결과가 없습니다. 검색어나 분류를 바꿔 보세요."
          : "";
    }

    renderCategoryFilters(originalProducts, (categoryId) => {
      searchInput.value = "";
      if (searchScrollTimer !== null) {
        window.clearTimeout(searchScrollTimer);
        searchScrollTimer = null;
      }
      selectedCategory = selectedCategory === categoryId ? null : categoryId;
      for (const button of categoryFilters.querySelectorAll(".category-filter")) {
        button.setAttribute(
          "aria-pressed",
          String(button.dataset.category === selectedCategory)
        );
      }
      updateProductView();
      if (selectedCategory !== null) {
        scrollToProductSection();
      }
    });

    searchInput.addEventListener("input", () => {
      clearSelectedCategory();
      const hasSearchTerm = searchInput.value.trim().length > 0;
      updateProductView();

      if (searchScrollTimer !== null) {
        window.clearTimeout(searchScrollTimer);
      }
      searchScrollTimer = null;

      if (hasSearchTerm) {
        searchScrollTimer = window.setTimeout(() => {
          searchScrollTimer = null;
          scrollToProductSection();
        }, 250);
      }
    });

    resetButton.addEventListener("click", () => {
      searchInput.value = "";
      if (searchScrollTimer !== null) {
        window.clearTimeout(searchScrollTimer);
        searchScrollTimer = null;
      }
      clearSelectedCategory();
      updateProductView();
    });

    updateProductView();

    if (originalProducts.length === 0) {
      productMessage.classList.remove("is-error");
      productMessage.textContent = "등록된 상품이 없습니다.";
      return;
    }
  } catch (error) {
    productMessage.classList.add("is-error");
    productMessage.textContent = error instanceof Error
      ? error.message
      : "상품 데이터를 불러오지 못했습니다.";
    console.error("상품 데이터를 불러오는 중 문제가 발생했습니다.", error);
  }
}

showProducts();
