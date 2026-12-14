const productList = document.querySelector("#product-list");
const productStatus = document.querySelector("#product-status");
const productImages = {
  머그컵: "./images/mug.png",
  에코백: "./images/eco-bag.png",
  노트: "./images/notebook.png",
};
const wonFormatter = new Intl.NumberFormat("ko-KR");

function createProductCard(product) {
  const card = document.createElement("article");
  card.className = "product-card";

  const visual = document.createElement("div");
  visual.className = "product-visual";

  const image = document.createElement("img");
  image.className = "product-image";
  image.src = productImages[product.name] ?? "";
  image.alt = `${product.name} 상품 사진`;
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
  return card;
}

async function showProducts() {
  try {
    const response = await fetch("./products.json");
    if (!response.ok) {
      throw new Error(`상품 목록을 불러오지 못했습니다. (HTTP ${response.status})`);
    }

    const products = await response.json();
    if (!Array.isArray(products)) {
      throw new Error("상품 목록 형식이 올바르지 않습니다.");
    }

    const cards = products.map(createProductCard);
    productList.replaceChildren(...cards);
    productStatus.textContent = "";
  } catch (error) {
    productStatus.classList.add("is-error");
    productStatus.textContent = error instanceof Error
      ? `${error.message} 페이지를 로컬 웹 서버로 열어 주세요.`
      : "상품 목록을 불러오지 못했습니다. 페이지를 로컬 웹 서버로 열어 주세요.";
    console.error("상품 목록을 불러오는 중 문제가 발생했습니다.", error);
  }
}

showProducts();
