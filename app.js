const productList = document.querySelector("#products");
const productMessage = document.querySelector("#message");
const wonFormatter = new Intl.NumberFormat("ko-KR");

function createProductCard(product) {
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

  info.append(name, price);
  card.append(visual, info, addButton);
  return card;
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

    const validProducts = products.filter((product) =>
      product !== null
      && typeof product === "object"
      && Number.isInteger(product.price)
      && product.price >= 0
    );

    if (validProducts.length === 0) {
      productMessage.classList.remove("is-error");
      productMessage.textContent = "등록된 상품이 없습니다.";
      return;
    }

    const cards = validProducts.map(createProductCard);
    productList.replaceChildren(...cards);
    productMessage.classList.remove("is-error");
    productMessage.textContent = "";
  } catch (error) {
    productMessage.classList.add("is-error");
    productMessage.textContent = error instanceof Error
      ? error.message
      : "상품 데이터를 불러오지 못했습니다.";
    console.error("상품 데이터를 불러오는 중 문제가 발생했습니다.", error);
  }
}

showProducts();
